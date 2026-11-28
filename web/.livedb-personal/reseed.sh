cd /c/hope/ProQatar/backend
rm -f /c/hope/ProQatar/web/.livedb-personal/live.sqlite3
rm -rf /c/hope/ProQatar/web/.livedb-personal/private
.venv/Scripts/python manage.py migrate --noinput 2>&1 | tail -1
.venv/Scripts/python manage.py seed_catalogue 2>&1 | tail -1 | cut -c1-80
.venv/Scripts/python manage.py seed_demo --yes 2>&1 | tail -2 | cut -c1-200
