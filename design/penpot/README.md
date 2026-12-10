# Penpot (local design tool)

Self-hosted [Penpot](https://penpot.app) for the storefront and admin design work. Local use only.
Install guide followed: https://help.penpot.app/technical-guide/getting-started/docker/

## Run

```bash
cd design/penpot
./up.sh          # first run writes .env with random secrets, then starts the stack
./up.sh ps       # status
./up.sh logs     # follow logs
./up.sh down     # stop (data stays in Docker volumes)
```

- Penpot: http://localhost:9001
- Mail inbox (Mailpit, catches every email Penpot sends): http://localhost:8025
- Login email and password: see `PENPOT_LOGIN_EMAIL` and `PENPOT_LOGIN_PASSWORD` in `.env` (not committed).

## Notes

- Version is pinned in `.env` as `PENPOT_VERSION` (currently 2.20.0). Upgrade by changing it, then `./up.sh up`; take a backup of the volumes first.
- `PENPOT_SECRET_KEY` must stay the same across restarts, otherwise sessions and tokens break. Never commit `.env`.
- Ports are bound to `127.0.0.1`. Telemetry is off. Email verification is off because mail never leaves the machine.
- The script sets `DOCKER_CONTEXT=default` for its own commands because the Docker Desktop context on this machine is not running. Set `DOCKER_CONTEXT` yourself to override.
- Create more profiles: `DOCKER_CONTEXT=default docker compose -p penpot exec penpot-backend python3 manage.py create-profile`.
- Data lives in the Docker volumes `penpot_penpot_postgres_v15` and `penpot_penpot_assets`.
