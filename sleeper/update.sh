#!/bin/bash
# Run on sleeper-one after changing anything in sleeper/. Fetches the new program from the House,
# restarts, and makes a fresh clean checkpoint with an empty memory folder.
set -e
cd /home/sprite/one-note
node update.mjs
sha256sum sleeper/*.js
sprite-env services restart http >/dev/null
sleep 3
[ "$(find /home/sprite/memory -type f | wc -l)" = 0 ] || { echo "memory is not empty"; exit 1; }
sprite-env checkpoint delete clean >/dev/null
sprite-env checkpoint create clean --comment "empty memory" >/dev/null
echo "clean checkpoint made"
