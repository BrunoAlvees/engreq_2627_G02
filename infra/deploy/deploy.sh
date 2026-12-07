#!/usr/bin/env bash
# Automatic deploy of FAIR-AMAP on hpserver (https://fairamap.b-host.me).
# Run every 2 minutes by the systemd user timer fairamap-deploy.timer.
# Deploys the latest commit of main, but only after the GitHub CI workflow passed on it.
# The whole script sits in main() so bash reads it all before "git reset" can change this file.
set -euo pipefail

main() {
  local repo_dir="${FAIRAMAP_DIR:-$HOME/apps/fairamap}"
  local github_repo="BrunoAlvees/engreq_2627_G02"
  local state_dir="$repo_dir/.deploy"
  mkdir -p "$state_dir"
  exec 9>"$state_dir/lock"
  flock -n 9 || exit 0   # another run is still deploying

  cd "$repo_dir"
  git fetch -q origin main
  local sha short
  sha=$(git rev-parse origin/main)
  short=${sha:0:7}

  [ "$sha" = "$(cat "$state_dir/deployed" 2>/dev/null)" ] && exit 0
  [ "$sha" = "$(cat "$state_dir/failed" 2>/dev/null)" ] && exit 0

  # CI result for this commit (public repo: no token needed).
  local ci
  ci=$(curl -fsS "https://api.github.com/repos/$github_repo/commits/$sha/check-runs?check_name=test-and-build" \
        | python3 -c 'import json,sys; r=json.load(sys.stdin)["check_runs"]; print(r[0]["conclusion"] or r[0]["status"] if r else "none")')
  case "$ci" in
    success) ;;
    failure|cancelled|timed_out|action_required)
      echo "$(date -Is) $short not deployed: CI $ci"; echo "$sha" > "$state_dir/failed"; exit 0 ;;
    *) echo "$(date -Is) $short waiting for CI ($ci)"; exit 0 ;;
  esac

  echo "$(date -Is) deploying $short"
  git reset -q --hard "$sha"
  APP_VERSION="$short" docker compose --env-file app/.env.prod -f app/docker-compose.prod.yml up -d --build --remove-orphans

  # Health check: the API answers with the new version.
  local i
  for i in $(seq 1 30); do
    if curl -fsS http://127.0.0.1:8097/api/health | grep -q "\"$short\""; then
      echo "$sha" > "$state_dir/deployed"
      echo "$(date -Is) deployed $short"
      docker image prune -f >/dev/null
      exit 0
    fi
    sleep 2
  done
  echo "$(date -Is) $short deployed but /api/health does not answer: see docker compose -p fairamap logs"
  echo "$sha" > "$state_dir/failed"
  exit 1
}

main "$@"
