"""Login, permission and workflow test. WRITES rows: only runs on a database ending in _test."""
import os
from dotenv import load_dotenv
load_dotenv()
assert os.getenv("DB_NAME","").endswith("_test"), "Set DB_NAME to a throwaway *_test database."
from app import app, tx
from werkzeug.security import generate_password_hash
with tx() as cur:
    cur.execute("UPDATE users SET password_hash=%s WHERE user_id IN (1,2,3)", (generate_password_hash("test-pass-1"),))
    cur.execute("SELECT user_id,email,role FROM users WHERE user_id IN (1,2,3)")
    accounts = {u["role"]: u["email"] for u in cur.fetchall()}

def call(c, method, url, code, json=None):
    r = c.open(url, method=method, json={} if json is None and method != "GET" else json)
    assert r.status_code == code, (method, url, r.status_code, r.json)
    return r.json

def login(role):
    c = app.test_client()
    call(c,"POST","/api/login",200,{"email":accounts[role],"password":"test-pass-1","portal":role})
    return c

anon = app.test_client()
call(anon,"POST","/api/login",401,{"email":accounts["admin"],"password":"wrong","portal":"admin"})
call(anon,"POST","/api/login",403,{"email":accounts["student"],"password":"test-pass-1","portal":"admin"})
admin, org, student = login("admin"), login("organizer"), login("student")
ev = dict(title="TechFest 2027", club_id=1, venue_id=1, capacity=50, event_date="2027-03-01T10:00")
call(anon,"POST","/api/events",401,ev); call(student,"POST","/api/events",403,ev)
eid = call(org,"POST","/api/events",201,ev)["event_id"]
status, reg, fb = (f"/api/events/{eid}/{x}" for x in ("status","register","feedback"))
for c in (student, org): call(c,"POST",status,403,{"status":"approved"})
call(admin,"POST",status,200,{"status":"approved"})
call(anon,"POST",reg,401); call(admin,"POST",reg,403)
call(student,"POST",reg,200); call(student,"POST",reg,409)
rid = next(r["registration_id"] for r in call(org,"GET","/api/data",200)["registrations"] if r["event_id"]==eid)
att = f"/api/registrations/{rid}/attendance"
call(student,"PUT",att,403,{"attended":True}); call(org,"PUT",att,200,{"attended":True})
call(student,"POST",fb,201,{"rating":5}); call(student,"POST",fb,409,{"rating":5})
call(org,"POST","/api/notifications",403,{"message":"x"}); call(admin,"POST","/api/notifications",201,{"message":"Hello"})
assert call(anon,"GET","/api/data",200)["users"] == [] and call(student,"GET","/api/data",200)["users"] == []
assert len(call(admin,"GET","/api/data",200)["users"]) >= 3
call(student,"POST","/api/logout",200); call(student,"POST",reg,401)
print("All login, permission and workflow checks passed")
