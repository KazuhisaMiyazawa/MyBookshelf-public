#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
. ./pi.conf
: "${BOOKSHELF_LAN:?}" "${NODE_RUNNER:?}"
export BOOKSHELF_LAN BOOKSHELF_HOST
exec "$NODE_RUNNER" "$PWD/server.mjs"
