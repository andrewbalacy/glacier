# Local development

Local runs use a private PostgreSQL cluster that listens on a Unix socket only, with no TCP port and no password. The API runs on loopback. No hosted credentials are needed.

You need PostgreSQL 16 or later, Python 3.11, Node 22 and a Unix-like system. Run everything from the repository root as a normal user, because PostgreSQL refuses to run as root.

## Set up once

Set `PGBIN` to the folder that holds `initdb` and `pg_ctl` on your machine.

```sh
umask 077
mkdir -m 700 .glacier-local
python3.11 -m venv api/.venv
api/.venv/bin/python -m pip install -r api/requirements.txt
"$PGBIN/initdb" -D .glacier-local/data --auth-local=peer --auth-host=reject --locale=C --encoding=UTF8
(cd web && npm ci)
```

## Start

```sh
"$PGBIN/pg_ctl" -D "$PWD/.glacier-local/data" -l "$PWD/.glacier-local/db.log" \
  -o "-h '' -k $PWD/.glacier-local -p 55432 -c unix_socket_permissions=0700" -w start
api/.venv/bin/python api/local_dev.py migrate
api/.venv/bin/python api/local_dev.py backfill
api/.venv/bin/python api/local_dev.py serve
```

`migrate` creates the database and applies `supabase/migrations`. `backfill` fetches real public data from Kraken, so it needs internet access. `serve` starts the API on 127.0.0.1:8001 with its scheduler, which polls every 60 seconds.

In a second terminal:

```sh
cd web
GLACIER_LOCAL=1 npm run dev -- --port 3081
```

Open http://localhost:3081. A banner marks local development.

## Database tests

Most API tests need no database. One opt-in test checks the migrations in a throwaway schema on the running local cluster:

```sh
cd api && GLACIER_LOCAL_TESTS=1 .venv/bin/python -m pytest -q
```

## Stop

Stop the API and the frontend with Ctrl+C, then:

```sh
"$PGBIN/pg_ctl" -D "$PWD/.glacier-local/data" -m fast -w stop
```
