# Deploy: https://fairamap.b-host.me

Every push to `main` is tested and, if the tests pass, published automatically.

```
push to main ─► GitHub Actions CI (.github/workflows/ci.yml: npm ci, test, build)
                     │ passes
hpserver, every 2 min (fairamap-deploy.timer) ─► infra/deploy/deploy.sh
   git fetch ─► new commit with green CI? ─► docker compose up --build ─► /api/health shows the new version
```

- Branches of each US (D9) only run the CI; nothing is published until they are merged into `main`.
- A commit whose CI fails is **not** published; the site keeps the previous version.
- The deployed commit shows in https://fairamap.b-host.me/api/health (`version`).
- Why the server pulls instead of GitHub pushing: the repository is public, and a GitHub
  self-hosted runner on a public repository would let anyone's pull request run code on the server.

## On hpserver

| What | Where |
|---|---|
| Deploy clone (do not edit by hand) | `~/apps/fairamap` |
| Database password and email settings (not versioned) | `~/apps/fairamap/app/.env.prod` (`DB_PASSWORD=...`, SMTP lines below) |
| Containers | `docker compose -p fairamap ps` (db, backend, web on 127.0.0.1:8097) |
| Public address | Cloudflare tunnel: `fairamap.b-host.me` → `http://127.0.0.1:8097` |

```
journalctl --user -u fairamap-deploy -n 30     # what the deploy did
systemctl --user start fairamap-deploy         # deploy now instead of waiting
docker compose -p fairamap logs -f backend     # API logs
rm ~/apps/fairamap/.deploy/failed              # retry a commit that failed
```

## Emails (US2, SMTP through Resend)

Add these lines to `~/apps/fairamap/app/.env.prod` on the server, with the Resend API key as the password
(never in the repository, which is public), then deploy again (`systemctl --user start fairamap-deploy`, or
`docker compose -p fairamap up -d backend` from `~/apps/fairamap/app` with the same `--env-file` and `-f` as
`deploy.sh`). Without `SMTP_HOST` the emails are only printed in the backend log.

```
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_USER=resend
SMTP_PASSWORD=<the Resend API key>
EMAIL_FROM=FAIR-AMAP <noreply@b-host.me>
```

On start the backend log says which one is used: `Emails: SMTP smtp.resend.com:465, from ...` or
`Emails: printed in the server log (SMTP_HOST not set)`. Resend's free plan sends 100 emails a day.

## First installation (already done on 07/12/2026)

```
git clone https://github.com/BrunoAlvees/engreq_2627_G02.git ~/apps/fairamap
echo "DB_PASSWORD=$(openssl rand -hex 24)" > ~/apps/fairamap/app/.env.prod
cp ~/apps/fairamap/infra/deploy/fairamap-deploy.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now fairamap-deploy.timer
```

Tunnel (needs sudo):

```
cloudflared tunnel route dns <tunnel-name> fairamap.b-host.me
sudo nano /etc/cloudflared/config.yml   # add, before the final catch-all rule:
#   - hostname: fairamap.b-host.me
#     service: http://127.0.0.1:8097
sudo systemctl restart cloudflared
```
