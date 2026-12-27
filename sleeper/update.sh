#!/bin/bash
# Run on sleeper-one after changing anything in sleeper/, with the House's website stopped, so that no night
# starts in the middle. Fetches the new program, restarts, and makes a fresh clean checkpoint.
set -e
cd /home/sprite/one-note
node update.mjs
sha256sum sleeper/*.js
sprite-env services restart http >/dev/null
sleep 3
[ "$(find /home/sprite/memory -type f | wc -l)" = 0 ] || { echo "memory is not empty"; exit 1; }
[ ! -e /home/sprite/marker ] || { echo "the marker is still here"; exit 1; }
sprite-env checkpoint delete clean >/dev/null
sprite-env checkpoint create clean --comment "empty memory" >/dev/null
echo "clean checkpoint made"
