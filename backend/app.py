import os, secrets, time
from contextlib import contextmanager
from datetime import datetime, timedelta
from functools import wraps
import mysql.connector
from dotenv import load_dotenv
from flask import Flask, g, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()
app = Flask(__name__)
app.config.update(SECRET_KEY=os.getenv("SECRET_KEY") or secrets.token_hex(32),
    SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", PERMANENT_SESSION_LIFETIME=timedelta(days=7))
DUMMY_HASH = generate_password_hash(secrets.token_hex(16))
failures = {}  # email -> times of recent failed logins

@app.before_request
def json_only():  # blocks cross-site form posts
    if request.method not in ("GET","HEAD","OPTIONS") and not request.is_json:
        return jsonify(error="Send JSON."), 415

class Bad(Exception):
    def __init__(self, msg, code=400): self.msg, self.code = msg, code

@contextmanager
def tx():
    db = mysql.connector.connect(host=os.getenv("DB_HOST","127.0.0.1"), port=int(os.getenv("DB_PORT","3306")),
        user=os.getenv("DB_USER","root"), password=os.getenv("DB_PASSWORD",""),
        database=os.getenv("DB_NAME","campusconnect"), connection_timeout=5)
    try:
        db.start_transaction(isolation_level="READ COMMITTED")
        yield db.cursor(dictionary=True)
        db.commit()
    except Exception:
        db.rollback(); raise
    finally:
        db.close()

def rows(c, sql, args=()):
    c.execute(sql, args); return c.fetchall()

def one(c, sql, args, missing):
    r = rows(c, sql, args)
    if not r: raise Bad(missing, 404)
    return r[0]

def notify(c, user, msg):
    c.execute("INSERT INTO notifications (user_id,message) VALUES (%s,%s)", (user, msg))

def notify_role(c, role, msg):
    c.execute("INSERT INTO notifications (user_id,message) SELECT user_id,%s FROM users WHERE role=%s", (msg, role))

def current(c):
    found = rows(c, "SELECT user_id,name,email,role FROM users WHERE user_id=%s", (session.get("uid"),))
    return found[0] if found else None

def need(*roles):
    def wrap(fn):
        @wraps(fn)
        def inner(*args, **kw):
            with tx() as c: user = current(c)  # role is read from the database on every request
            if not user: raise Bad("Please log in.", 401)
            if roles and user["role"] not in roles: raise Bad("Your account can't do this.", 403)
            g.user = user
            return fn(*args, **kw)
        return inner
    return wrap

def body():
    d = request.get_json(silent=True)
    if not isinstance(d, dict): raise Bad("Send a JSON object.")
    return d

@app.errorhandler(Bad)
def bad(e): return jsonify(error=e.msg), e.code

@app.errorhandler(mysql.connector.Error)
def db_error(e):
    app.logger.error(e)
    if e.errno == 1062: return jsonify(error="That record already exists."), 409
    return jsonify(error="Database error. Check backend/.env and that MySQL is running."), 500

@app.post("/api/login")
def login():
    d = body()
    email, password = str(d.get("email","")).strip().lower(), str(d.get("password",""))
    recent = [t for t in failures.get(email, []) if time.time()-t < 300]
    if len(recent) >= 5: raise Bad("Too many attempts. Wait five minutes.", 429)
    with tx() as c:
        found = rows(c, "SELECT user_id,name,email,role,password_hash FROM users WHERE email=%s", (email,))
    try: ok = check_password_hash(found[0]["password_hash"] if found else DUMMY_HASH, password)
    except ValueError: ok = False
    if not (found and ok):
        failures[email] = recent + [time.time()]
        raise Bad("Wrong email or password.", 401)
    user = found[0]; user.pop("password_hash")
    if user["role"] != d.get("portal"): raise Bad("This account can't sign in at this building.", 403)
    failures.pop(email, None)
    session.clear(); session["uid"] = user["user_id"]; session.permanent = d.get("remember") is True
    return jsonify(user=user)

@app.post("/api/logout")
def logout():
    session.clear(); return jsonify(ok=True)

@app.get("/api/me")
def me():
    with tx() as c: return jsonify(user=current(c))

@app.get("/api/data")
def data():
    with tx() as c:
        user = current(c)
        role, uid = (user["role"], user["user_id"]) if user else (None, 0)
        def scoped(sql, where, order=""):
            if role == "admin": return rows(c, f"{sql} {order}")
            return rows(c, f"{sql} WHERE {where} {order}", (uid,))
        # visitors and students see approved events; organizers also see their own
        event_filter = "e.status='approved'" if role != "organizer" else "(e.status='approved' OR e.created_by=%s)"
        event_sql = """SELECT e.event_id,e.title,e.description,e.category,e.capacity,e.status,e.created_by,
            CAST(e.event_date AS CHAR) event_date, CAST(e.registration_deadline AS CHAR) registration_deadline, c.club_name, v.venue_name,
            (SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.event_id AND r.status='registered') registered
            FROM events e LEFT JOIN clubs c USING(club_id) LEFT JOIN venues v USING(venue_id)"""
        if role != "admin": event_sql += " WHERE " + event_filter
        mine = lambda alias: "e.created_by=%s" if role == "organizer" else f"{alias}.user_id=%s"
        return jsonify(
            events=rows(c, event_sql + " ORDER BY e.event_date", (uid,) if role == "organizer" else ()),
            registrations=scoped("""SELECT r.registration_id,r.user_id,r.event_id,r.status,u.name,e.title,a.attended
                FROM registrations r JOIN users u USING(user_id) JOIN events e USING(event_id)
                LEFT JOIN attendance a USING(registration_id)""", mine("r"), "ORDER BY r.registration_id"),
            feedback=scoped("""SELECT f.feedback_id,f.user_id,f.event_id,f.rating,f.comments,u.name,e.title
                FROM feedback f JOIN users u USING(user_id) JOIN events e USING(event_id)""", mine("f")),
            notifications=rows(c, "SELECT notification_id,user_id,message,is_read FROM notifications WHERE user_id=%s ORDER BY notification_id DESC", (uid,)),
            users=rows(c, "SELECT user_id,name,email,role,department FROM users") if role == "admin" else [],
            clubs=rows(c, "SELECT club_id,club_name,description,email FROM clubs"),
            venues=rows(c, "SELECT venue_id,venue_name,location,capacity FROM venues"))

def when(value, label):
    try: return datetime.fromisoformat(value)
    except (TypeError, ValueError): raise Bad(f"{label} is not a valid date.")

@app.post("/api/events")
@need("organizer")
def create_event():
    d = body()
    title, category = str(d.get("title","")).strip(), str(d.get("category","")).strip()
    if not title or len(title) > 200: raise Bad("Title is required (up to 200 characters).")
    if len(category) > 100: raise Bad("Category is too long.")
    try: club, venue, cap = int(d["club_id"]), int(d["venue_id"]), int(d["capacity"])
    except (KeyError, TypeError, ValueError): raise Bad("Choose a club, a venue and a capacity.")
    start = when(d.get("event_date"), "Event date")
    end = when(d["registration_deadline"], "Deadline") if d.get("registration_deadline") else None
    if start <= datetime.now(): raise Bad("Event date must be in the future.")
    if end and end > start: raise Bad("Deadline must be before the event.")
    with tx() as c:
        one(c, "SELECT club_id FROM clubs WHERE club_id=%s", (club,), "Club not found.")
        v = one(c, "SELECT capacity FROM venues WHERE venue_id=%s", (venue,), "Venue not found.")
        if cap < 1 or (v["capacity"] and cap > v["capacity"]): raise Bad("Capacity must be at least 1 and fit the venue.")
        c.execute("""INSERT INTO events (title,description,category,club_id,venue_id,created_by,event_date,registration_deadline,capacity)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""", (title, str(d.get("description","")), category, club, venue, g.user["user_id"], start, end, cap))
        new = c.lastrowid
        notify_role(c, "admin", f"{title} is waiting for approval.")
    return jsonify(event_id=new), 201

@app.post("/api/events/<int:eid>/status")
@need("admin")
def set_status(eid):
    status = body().get("status")
    if status not in ("approved","rejected"): raise Bad("Status must be approved or rejected.")
    with tx() as c:
        e = one(c, "SELECT title,status,created_by FROM events WHERE event_id=%s FOR UPDATE", (eid,), "Event not found.")
        if e["status"] != "pending": raise Bad("Only pending events can be reviewed.", 409)
        c.execute("UPDATE events SET status=%s WHERE event_id=%s", (status, eid))
        notify(c, e["created_by"], f"{e['title']} was {status}.")
        if status == "approved": notify_role(c, "student", f"New event open: {e['title']}")
    return jsonify(ok=True)

@app.route("/api/events/<int:eid>/register", methods=["POST","DELETE"])
@need("student")
def register(eid):
    uid = g.user["user_id"]
    with tx() as c:
        e = one(c, """SELECT title,status,capacity, COALESCE(registration_deadline,event_date) < NOW() closed
            FROM events WHERE event_id=%s FOR UPDATE""", (eid,), "Event not found.")
        found = rows(c, "SELECT r.registration_id,r.status,a.attended FROM registrations r LEFT JOIN attendance a USING(registration_id) WHERE r.user_id=%s AND r.event_id=%s", (uid, eid))
        old = found[0] if found else None
        if request.method == "DELETE":
            if not old or old["status"] != "registered": raise Bad("You are not registered.", 409)
            if old["attended"]: raise Bad("Attendance is already marked, so this cannot be cancelled.", 409)
            c.execute("UPDATE registrations SET status='cancelled' WHERE registration_id=%s", (old["registration_id"],))
        else:
            if e["status"] != "approved": raise Bad("This event is not open.", 409)
            if e["closed"]: raise Bad("Registration has closed.", 409)
            if old and old["status"] == "registered": raise Bad("You are already registered.", 409)
            n = one(c, "SELECT COUNT(*) n FROM registrations WHERE event_id=%s AND status='registered'", (eid,), "")["n"]
            if e["capacity"] and n >= e["capacity"]: raise Bad("This event is full.", 409)
            if old: c.execute("UPDATE registrations SET status='registered', registration_date=NOW() WHERE registration_id=%s", (old["registration_id"],))
            else: c.execute("INSERT INTO registrations (user_id,event_id) VALUES (%s,%s)", (uid, eid))
            notify(c, uid, f"You are registered for {e['title']}.")
    return jsonify(ok=True)

@app.put("/api/registrations/<int:rid>/attendance")
@need("organizer")
def attendance(rid):
    present = body().get("attended")
    if not isinstance(present, bool): raise Bad("attended must be true or false.")
    with tx() as c:
        r = one(c, "SELECT r.status,e.created_by FROM registrations r JOIN events e USING(event_id) WHERE r.registration_id=%s FOR UPDATE", (rid,), "Registration not found.")
        if r["status"] != "registered": raise Bad("That registration was cancelled.", 409)
        if r["created_by"] != g.user["user_id"]: raise Bad("This is another organizer's event.", 403)
        c.execute("""INSERT INTO attendance (registration_id,attended,marked_at) VALUES (%s,%s,NOW())
            ON DUPLICATE KEY UPDATE attended=%s, marked_at=NOW()""", (rid, present, present))
    return jsonify(ok=True)

@app.post("/api/events/<int:eid>/feedback")
@need("student")
def feedback(eid):
    d = body(); rating = d.get("rating"); uid = g.user["user_id"]
    if type(rating) is not int or not 1 <= rating <= 5: raise Bad("Rating must be 1 to 5.")
    with tx() as c:
        if not rows(c, """SELECT 1 FROM registrations r JOIN attendance a USING(registration_id)
            WHERE r.user_id=%s AND r.event_id=%s AND r.status='registered' AND a.attended=1""", (uid, eid)):
            raise Bad("Feedback opens after your attendance is marked.", 409)
        if rows(c, "SELECT 1 FROM feedback WHERE user_id=%s AND event_id=%s", (uid, eid)):
            raise Bad("You already gave feedback.", 409)
        c.execute("INSERT INTO feedback (user_id,event_id,rating,comments) VALUES (%s,%s,%s,%s)", (uid, eid, rating, str(d.get("comments",""))))
    return jsonify(ok=True), 201

@app.post("/api/notifications")
@need("admin")
def broadcast():
    msg = str(body().get("message","")).strip()
    if not msg: raise Bad("Write a message first.")
    with tx() as c:
        notify_role(c, "student", msg)
    return jsonify(ok=True), 201

@app.post("/api/notifications/<int:nid>/read")
@need()
def mark_read(nid):
    with tx() as c: c.execute("UPDATE notifications SET is_read=1 WHERE notification_id=%s AND user_id=%s", (nid, g.user["user_id"]))
    return jsonify(ok=True)

if __name__ == "__main__":
    app.run(port=5000)
