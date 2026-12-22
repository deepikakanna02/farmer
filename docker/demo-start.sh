#!/usr/bin/env bash
set -euo pipefail

if [ -z "${MONGO_URI:-}" ]; then
  # Not in /tmp: hosts such as Render can mount an empty one there, and if it is in memory the database eats the RAM.
  data=/var/lib/farm-demo
  # Reachable only from inside the container. The small cache leaves room for Node in 512 MB.
  if ! mongod --dbpath "$data" --bind_ip 127.0.0.1 --wiredTigerCacheSizeGB 0.25 --quiet --logpath "$data/mongod.log" --fork >/dev/null; then
    echo 'The bundled MongoDB did not start:' >&2
    tail -n 20 "$data/mongod.log" >&2 || true
    exit 1
  fi
  export MONGO_URI=mongodb://127.0.0.1:27017/farmtrade
fi
exec node server.js
