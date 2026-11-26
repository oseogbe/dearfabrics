#!/usr/bin/env bash
# Download a Higgsfield result and log it: scripts/fetch_generated.sh <name> <job_id> <url> [quality]
set -e
dir="$(dirname "$0")/../assets/generated-raw"
mkdir -p "$dir"
curl -sSf --retry 4 --retry-all-errors --max-time 90 -o "$dir/$1.png" "$3"
printf '%s\t%s\t%s\n' "$1" "$2" "${4:-medium/2k}" >> "$dir/jobs.tsv"
echo "$1 ok"
