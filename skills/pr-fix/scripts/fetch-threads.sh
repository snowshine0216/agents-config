#!/usr/bin/env bash
# Print unresolved review threads of a PR as JSON.
# Usage: fetch-threads.sh OWNER REPO PR_NUMBER
set -euo pipefail

usage() {
  echo "usage: $0 OWNER REPO PR_NUMBER" >&2
  exit 2
}

fetch() {
  local owner=$1 repo=$2 number=$3
  gh api graphql \
    -f owner="$owner" -f repo="$repo" -F number="$number" \
    -f query='
      query($owner:String!, $repo:String!, $number:Int!) {
        repository(owner:$owner, name:$repo) {
          pullRequest(number:$number) {
            reviewThreads(first:100) {
              nodes {
                id isResolved isOutdated path line
                comments(first:10) { nodes { author { login } body } }
              }
            }
          }
        }
      }'
}

main() {
  [ $# -eq 3 ] || usage
  fetch "$1" "$2" "$3" \
    | jq '[.data.repository.pullRequest.reviewThreads.nodes[]
           | select(.isResolved == false)]'
}

main "$@"
