#!/bin/bash
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin
cd "$(dirname "$0")"
exec 9>publish.lock
flock -n 9 || exit 1
echo "$(date -Is) starting"
tmp=$(mktemp -d)
trap 'rc=$?; rm -rf -- "$tmp"; echo "$(date -Is) exit=$rc"' EXIT
. ./pi.conf
: "${NODE_RUNNER:?}" "${PUBLISH_NAME:?}" "${PUBLISH_EMAIL:?}" "${PUBLISH_KEY:?}" "${PUBLISH_REPO:?}"
unset DB_FILE
"$NODE_RUNNER" --no-warnings "$PWD/export-books.mjs" > "$tmp/books.json"
export PUBLISH_KEY
export GIT_SSH_COMMAND='ssh -F /dev/null -o BatchMode=yes -o ConnectTimeout=30 -o ServerAliveInterval=30 -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -i "$PUBLISH_KEY"'
git clone --quiet --depth 1 --branch main --single-branch -- "$PUBLISH_REPO" "$tmp/site"
cd "$tmp/site"
test -f books.json && test ! -L books.json || exit 1
mv "$tmp/books.json" books.json
git add -- books.json
if git diff --cached --quiet; then
  echo "unchanged"
  exit 0
fi
git -c user.name="$PUBLISH_NAME" -c user.email="$PUBLISH_EMAIL" commit -m "Update public bookshelf" -- books.json
git push origin HEAD:refs/heads/main
