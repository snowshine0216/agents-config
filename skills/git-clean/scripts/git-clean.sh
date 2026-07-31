#!/usr/bin/env bash
# git-clean.sh — remove merged/gone local branches and their worktrees, and
# (optionally) prune origin + delete fully-merged remote branches.
#
# Dry-run by default: it prints a plan and changes nothing. Compatible with
# the stock macOS bash 3.2 (no associative arrays / mapfile).
set -euo pipefail

# ---- flag parsing (the only place module-level vars are assigned) ----------
MODE="dry-run"        # dry-run | execute
REMOTE=0              # also prune origin + delete merged remote branches
INCLUDE_UNMERGED=0    # also delete gone branches not merged into default

usage() {
  cat <<'EOF'
Usage: git-clean.sh [--dry-run|--execute] [--remote] [--include-unmerged]

  --dry-run           Print the plan, delete nothing (DEFAULT).
  --execute           Actually remove worktrees and delete branches.
  --remote            Also `git remote prune origin` and delete remote
                      branches fully merged into the default branch.
  --include-unmerged  Also delete branches whose upstream is [gone] even
                      when they are not merged into the default branch.
  -h, --help          Show this help.
EOF
}

parse_flags() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --dry-run) MODE="dry-run" ;;
      --execute) MODE="execute" ;;
      --remote) REMOTE=1 ;;
      --include-unmerged) INCLUDE_UNMERGED=1 ;;
      -h|--help) usage; exit 0 ;;
      *) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
    esac
    shift
  done
}

# ---- pure queries (read git state, echo results, mutate nothing) -----------
default_branch() {
  local ref
  ref=$(git symbolic-ref -q refs/remotes/origin/HEAD 2>/dev/null || true)
  if [ -n "$ref" ]; then printf '%s\n' "${ref#refs/remotes/origin/}"; return; fi
  local b
  for b in main master; do
    git show-ref -q --verify "refs/heads/$b" && { printf '%s\n' "$b"; return; }
  done
  git rev-parse --abbrev-ref HEAD
}

current_branch() { git rev-parse --abbrev-ref HEAD; }

# branches fully merged into the default branch (resolve local ref or origin/)
merged_branches() {
  local d="$1" ref="$1"
  git show-ref -q --verify "refs/heads/$d" || ref="origin/$d"
  git branch --format='%(refname:short)' --merged "$ref" 2>/dev/null || true
}

# local branches whose upstream is gone
gone_branches() {
  git for-each-ref --format='%(refname:short) %(upstream:track)' refs/heads \
    | awk '$2=="[gone]"{print $1}'
}

# head refs of open PRs (empty and silent when gh is missing/unauthed)
open_pr_branches() {
  command -v gh >/dev/null 2>&1 || return 0
  gh pr list --state open --json headRefName --jq '.[].headRefName' 2>/dev/null || true
}

# worktree path checked out on the given branch ("" if none)
worktree_for_branch() {
  local branch="$1" wt=""
  while IFS= read -r line; do
    case "$line" in
      "worktree "*) wt="${line#worktree }" ;;
      "branch refs/heads/$branch") printf '%s\n' "$wt"; return ;;
    esac
  done < <(git worktree list --porcelain)
}

# remote branches fully merged into origin/<default> (excludes HEAD + default)
merged_remote_branches() {
  local d="$1"
  git branch -r --format='%(refname:short)' --merged "origin/$d" 2>/dev/null \
    | grep -v -e '/HEAD$' -e '^origin$' -e "^origin/$d\$" || true
}

# names that must never be deleted (defaults + current + default + open PRs)
protected_list() {
  printf '%s\n' main master m2021 develop "$1" "$2"
  open_pr_branches
}

reason_label() {  # $1 merged(yes/no) $2 gone(yes/no)
  if [ "$1" = yes ] && [ "$2" = yes ]; then echo "merged,gone"
  elif [ "$1" = yes ]; then echo "merged"
  else echo "gone,unmerged"; fi
}

in_list() { printf '%s\n' "$2" | grep -Fxq -- "$1"; }

# ---- effects (only reached in --execute) -----------------------------------
remove_worktree() {
  local path="$1"
  [ -n "$path" ] && [ "$path" != "-" ] || return 0
  [ "$path" = "$(git rev-parse --show-toplevel)" ] && return 0
  git worktree remove --force "$path"
}

delete_branch() {  # $1 branch $2 force(yes/no)
  if [ "$2" = yes ]; then git branch -D "$1"
  else git branch -d "$1" 2>/dev/null || git branch -D "$1"; fi
}

# ---- orchestration ---------------------------------------------------------
print_header() {
  echo "git-clean plan  (mode: $MODE, remote: $REMOTE, include-unmerged: $INCLUDE_UNMERGED)"
  echo "default branch: $1   current branch: $2"
  echo
  printf '%-32s %-14s %-8s %s\n' BRANCH REASON ACTION WORKTREE
  printf '%-32s %-14s %-8s %s\n' "------" "------" "------" "--------"
}

# Prints the plan table and echoes chosen deletions as "branch|force|worktree".
plan_branches() {
  local default="$1" protected="$2" merged="$3" gone="$4" union branch
  union=$(printf '%s\n%s\n' "$merged" "$gone" | sed '/^$/d' | sort -u)
  while IFS= read -r branch; do
    [ -n "$branch" ] || continue
    if in_list "$branch" "$protected"; then
      printf '%-32s %-14s %-8s %s\n' "$branch" "protected" "keep" "-" >&2
      continue
    fi
    local m=no g=no wt force action
    in_list "$branch" "$merged" && m=yes
    in_list "$branch" "$gone" && g=yes
    wt=$(worktree_for_branch "$branch"); [ -n "$wt" ] || wt="-"
    if [ "$m" = yes ]; then action=delete; force=no
    elif [ "$g" = yes ] && [ "$INCLUDE_UNMERGED" -eq 1 ]; then action=delete; force=yes
    else action=skip; force=no; fi
    printf '%-32s %-14s %-8s %s\n' "$branch" "$(reason_label "$m" "$g")" "$action" "$wt" >&2
    if [ "$action" = delete ]; then printf '%s|%s|%s\n' "$branch" "$force" "$wt"; fi
  done <<EOF
$union
EOF
}

# Prints the remote plan and echoes chosen remote branch names to delete.
plan_remote() {
  local default="$1" protected="$2" r name
  echo "remote branches fully merged into origin/$default:" >&2
  while IFS= read -r r; do
    [ -n "$r" ] || continue
    name="${r#origin/}"
    if in_list "$name" "$protected"; then
      printf '  %-30s %s\n' "$r" "protected — keep" >&2
    else
      printf '  %-30s %s\n' "$r" "delete" >&2
      printf '%s\n' "$name"
    fi
  done <<EOF
$(merged_remote_branches "$default")
EOF
}

apply_branches() {  # reads "branch|force|worktree" lines on stdin
  local branch force wt
  while IFS='|' read -r branch force wt; do
    [ -n "$branch" ] || continue
    remove_worktree "$wt"
    delete_branch "$branch" "$force"
    echo "deleted branch $branch"
  done
  git worktree prune && echo "pruned worktree metadata"
}

apply_remote() {  # reads remote branch names on stdin
  git remote prune origin && echo "pruned origin remote-tracking refs"
  local name
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    git push origin --delete "$name" && echo "deleted remote branch origin/$name"
  done
}

main() {
  parse_flags "$@"
  git rev-parse --is-inside-work-tree >/dev/null 2>&1 \
    || { echo "error: not inside a git work tree" >&2; exit 1; }

  local DEFAULT CURRENT PROTECTED MERGED GONE PLAN REMOTE_PLAN=""
  DEFAULT=$(default_branch)
  CURRENT=$(current_branch)
  PROTECTED=$(protected_list "$DEFAULT" "$CURRENT" | sed '/^$/d' | sort -u)
  MERGED=$(merged_branches "$DEFAULT")
  GONE=$(gone_branches)

  print_header "$DEFAULT" "$CURRENT"
  PLAN=$(plan_branches "$DEFAULT" "$PROTECTED" "$MERGED" "$GONE")

  if [ "$REMOTE" -eq 1 ]; then
    echo
    if git remote get-url origin >/dev/null 2>&1; then
      REMOTE_PLAN=$(plan_remote "$DEFAULT" "$PROTECTED")
    else
      echo "no 'origin' remote; skipping --remote" >&2
      REMOTE=0
    fi
  fi

  if [ "$MODE" = "dry-run" ]; then
    echo
    echo "dry-run: nothing deleted. Re-run with --execute to apply."
    return 0
  fi

  echo
  echo "executing..."
  printf '%s\n' "$PLAN" | apply_branches
  if [ "$REMOTE" -eq 1 ]; then printf '%s\n' "$REMOTE_PLAN" | apply_remote; fi
  echo "done."
}

main "$@"
