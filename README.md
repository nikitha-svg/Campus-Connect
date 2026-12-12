# CampusConnect
Needs Node 18+, Python 3.10+, and your running MySQL with `campusconnect`.
The app writes rows but never changes tables. Never run the schema dump against the database.

## Setup (PowerShell)
In CampusConnect\backend (keep your existing .env):

    py -m venv .venv
    .venv\Scripts\python -m pip install -r requirements.txt
    .venv\Scripts\python set_password.py     (run once each for users 1, 2 and 3)
    .venv\Scripts\python app.py

In a second window, in CampusConnect\frontend:

    npm install
    npm run dev

Open http://localhost:5173.

`set_password.py` shows each account's login email and replaces only its password_hash with a salted hash.

## Stay logged in across backend restarts
Add one line to backend\.env, using the output of
`py -c "import secrets; print(secrets.token_hex(32))"`:

    SECRET_KEY=paste_the_value_here

## Using it
Student Centre, Organizer Studio and Administration each ask for that role's login.
One account is signed in per browser; logging in at another building switches accounts.
This setup is for local use. Hosting it online needs HTTPS, secure cookies and a production server.

## Tests
`backend/test_api.py` changes passwords and writes rows. It only runs when DB_NAME ends in `_test`.
