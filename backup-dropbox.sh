#!/bin/bash
set -eu
umask 077
export PATH=/usr/bin:/bin TZ=Asia/Tokyo
cd "$(dirname "$0")"
. ./pi.conf
: "${BACKUP_REMOTE:?}" "${RCLONE_BIN:?}"
export BACKUP_REMOTE RCLONE_BIN
exec 9>backup-dropbox.pid
flock -n 9 || { echo "$(date -Iseconds) SKIP already running"; exit 1; }
exec python3 - <<'PY'
import datetime as dt
import filecmp
import os
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import tempfile
from contextlib import closing

remote = os.environ['BACKUP_REMOTE']
rclone = os.environ['RCLONE_BIN']
today = dt.date.today()
name = 'books_{}.sqlite'.format(today)

def log(message):
    print(dt.datetime.now().isoformat(timespec='seconds'), message, flush=True)

def run(*args):
    return subprocess.check_output([rclone, *args], timeout=900)

def verify(path):
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro')) as db:
        if db.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
            raise ValueError('SQLite integrity check failed')
        return db.execute('SELECT count(*) FROM books').fetchone()[0]

def inventory():
    days = {}
    for item in json.loads(run('lsjson', remote, '--files-only', '--max-depth', '1')):
        filename = item['Path']
        match = re.fullmatch(r'books_([0-9]{4}-[0-9]{2}-[0-9]{2})\.sqlite', filename)
        if not match:
            continue
        try:
            day = dt.date.fromisoformat(match[1])
        except ValueError:
            continue
        if day <= today:
            days.setdefault(day, []).append(filename)
    return days

def backup(tmp):
    snapshot = tmp / 'snapshot.sqlite'
    check = tmp / 'check.sqlite'
    with closing(sqlite3.connect('file:books.sqlite?mode=ro', uri=True)) as src:
        with closing(sqlite3.connect(str(snapshot))) as dst:
            src.backup(dst, pages=256, sleep=0.2)
    count = verify(snapshot)
    run("mkdir", remote)
    days = inventory()
    target = name
    if target not in days.get(today, []):
        run('copyto', str(snapshot), remote+'/'+target, '--immutable')
    run('copyto', remote+'/'+target, str(check))
    if not filecmp.cmp(snapshot, check, shallow=False) or verify(check) != count:
        raise ValueError('Dropbox copy differs from snapshot; older copies retained')
    days = inventory()
    if target not in days.get(today, []):
        raise ValueError('Verified snapshot missing from listing')
    log('VERIFIED {} books={}'.format(target, count))
    ordered = sorted(days, reverse=True)
    # Never prune when the other retained day cannot be restored.
    if len(ordered) > 2:
        for previous in days[ordered[1]]:
            check.unlink()
            run('copyto', remote+'/'+previous, str(check))
            verify(check)
        for day in ordered[2:]:
            for old in days[day]:
                run('deletefile', remote+'/'+old)
                log('REMOVED '+old)
    log('OK retained days='+','.join(map(str, ordered[:2])))

try:
    with tempfile.TemporaryDirectory(prefix='mybookshelf-') as folder:
        backup(Path(folder))
except Exception as exc:
    log('ERROR '+str(exc))
    raise SystemExit(1)
PY
