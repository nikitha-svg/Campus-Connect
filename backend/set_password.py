"""Set the password of one existing account. Changes only that row's password_hash."""
from getpass import getpass
from werkzeug.security import generate_password_hash
from app import tx, rows

uid = int(input("User ID (1 admin, 2 organizer, 3 student): "))
with tx() as c:
    found = rows(c, "SELECT email,role FROM users WHERE user_id=%s", (uid,))
if not found: raise SystemExit("No such user.")
print(f"Login email: {found[0]['email']}  (role: {found[0]['role']})")
pw = getpass("New password (8+ characters, hidden): ")
if len(pw) < 8 or pw != getpass("Repeat it: "): raise SystemExit("Too short or not matching. Nothing changed.")
with tx() as c:
    c.execute("UPDATE users SET password_hash=%s WHERE user_id=%s", (generate_password_hash(pw), uid))
print("Password saved.")
