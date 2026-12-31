#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
export PORT=4173 DB_FILE="$PWD/books.sqlite"
exec /usr/bin/flock -n .lock /bin/sh ./node-run.sh >>server.log 2>&1
