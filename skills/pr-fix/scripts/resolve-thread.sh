#!/usr/bin/env bash
# Resolve a single PR review thread by its node id.
# Usage: resolve-thread.sh THREAD_ID
set -euo pipefail

usage() {
  echo "usage: $0 THREAD_ID" >&2
  exit 2
}

resolve() {
  local thread_id=$1
  gh api graphql \
    -f threadId="$thread_id" \
    -f query='
      mutation($threadId:ID!) {
        resolveReviewThread(input:{threadId:$threadId}) {
          thread { isResolved }
        }
      }'
}

main() {
  [ $# -eq 1 ] || usage
  resolve "$1" | jq '.data.resolveReviewThread.thread'
}

main "$@"
