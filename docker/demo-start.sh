#!/usr/bin/env bash
set -euo pipefail

if [ -z "${MONGO_URI:-}" ]; then
  # Reachable only from inside the container. The small cache leaves room for Node in 512 MB.
  mongod --dbpath /tmp/db --bind_ip 127.0.0.1 --wiredTigerCacheSizeGB 0.25 --quiet --logpath /tmp/mongod.log --fork >/dev/null
  export MONGO_URI=mongodb://127.0.0.1:27017/farmtrade
fi
exec node server.js
