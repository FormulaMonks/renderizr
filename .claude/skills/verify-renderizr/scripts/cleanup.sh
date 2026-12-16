#!/usr/bin/env bash
# Stops what a run started and drops its scratch state, keeping evidence/ and
# the logs. Usage: cleanup.sh <run-dir>
set -uo pipefail

run=${1:?run dir}
shopt -s nullglob
for file in "$run"/*.pid; do
    pid=$(cat "$file")
    if kill -0 "$pid" 2>/dev/null; then
        kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid"
        for _ in $(seq 20); do
            kill -0 "$pid" 2>/dev/null || break
            sleep 0.25
        done
        kill -KILL -- "-$pid" 2>/dev/null || true
        echo "stopped $(basename "$file" .pid) (group $pid)"
    fi
    rm -f "$file"
done
rm -rf "$run/site" "$run/edit"
echo "evidence kept in $run/evidence:"
ls "$run/evidence" 2>/dev/null
