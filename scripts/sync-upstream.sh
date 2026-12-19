#!/usr/bin/env bash
# Keep an exact mirror of huacnlee/nex's default branch and maintain a pull
# request from the sync branch into this fork's main branch. See
# docs/upstream-sync.md for the branch model, safety rules, and manual paths.
set -Eeuo pipefail
export GIT_TERMINAL_PROMPT=0

FORK_REPO="4fuu/nexu"
UPSTREAM_REPO="huacnlee/nex"
UPSTREAM_URL="https://github.com/${UPSTREAM_REPO}.git"
BASE_BRANCH="main"
MIRROR_BRANCH="upstream"
SYNC_BRANCH="sync"
SUMMARY_FILE="${GITHUB_STEP_SUMMARY:-/dev/null}"
MANUAL_PR_URL="https://github.com/${FORK_REPO}/compare/${BASE_BRANCH}...${SYNC_BRANCH}?expand=1"
PR_TITLE="ci: Sync upstream ${UPSTREAM_REPO}"
BOT_NAME="github-actions[bot]"
BOT_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"

log() {
  printf '[sync-upstream] %s\n' "$*"
}

annotate() {
  local kind=$1 message=$2
  message=${message//$'\r'/ }
  message=${message//$'\n'/ }
  printf '::%s::%s\n' "$kind" "$message"
}

fail() {
  local code=$1 message=$2
  shift 2
  annotate error "$message"
  {
    printf '## Upstream sync failed\n\n'
    printf '%s\n\n' "$message"
    if (($# > 0)); then
      printf '%s\n\n' "$@"
    fi
  } >> "$SUMMARY_FILE"
  exit "$code"
}

sanitize_text() {
  local text=${1//$'\r'/ }
  text=${text//$'\n'/ }
  text=${text//$'\t'/ }
  text=${text//\`/ }
  text=${text//</(}
  text=${text//>/)}
  printf '%s' "$text" | cut -c1-160
}

get_commit() {
  git rev-parse --verify --quiet "$1^{commit}" 2>/dev/null || true
}

ref_tree() {
  git rev-parse --verify "$1^{tree}" 2>/dev/null
}

max_commit_time() {
  local first second a b
  first=$1
  second=$2
  a=$(git show -s --format=%ct "$first")
  b=$(git show -s --format=%ct "$second")
  if ((a >= b)); then
    printf '%s\n' "$a"
  else
    printf '%s\n' "$b"
  fi
}

create_merge_commit() {
  local tree=$1 parent_one=$2 parent_two=$3 message=$4 date
  date=$(max_commit_time "$parent_one" "$parent_two")
  GIT_AUTHOR_NAME="$BOT_NAME" \
  GIT_AUTHOR_EMAIL="$BOT_EMAIL" \
  GIT_COMMITTER_NAME="$BOT_NAME" \
  GIT_COMMITTER_EMAIL="$BOT_EMAIL" \
  GIT_AUTHOR_DATE="@${date} +0000" \
  GIT_COMMITTER_DATE="@${date} +0000" \
    git -c commit.gpgsign=false commit-tree "$tree" \
      -p "$parent_one" -p "$parent_two" -m "$message"
}

# On success: MERGE_TREE is the merged tree. On a conflict: returns 1 and
# MERGE_CONFLICTS lists the conflicted paths (one per line). On a fatal error:
# returns the git exit code (>1).
merge_commit_trees() {
  local ours=$1 theirs=$2 output rc
  MERGE_TREE=""
  MERGE_CONFLICTS=""
  if output=$(git merge-tree --write-tree --name-only --no-messages "$ours" "$theirs"); then
    rc=0
  else
    rc=$?
  fi
  if ((rc == 0)); then
    MERGE_TREE=$(printf '%s\n' "$output" | sed -n '1p')
    [[ -n "$MERGE_TREE" ]] || return 2
    return 0
  fi
  if ((rc == 1)); then
    MERGE_CONFLICTS=$(printf '%s\n' "$output" | sed -n '2,$p' | sed '/^[[:space:]]*$/d')
    return 1
  fi
  return "$rc"
}

normalize_github_repo() {
  local url=$1 path
  case "$url" in
    https://github.com/*) path=${url#https://github.com/} ;;
    git@github.com:*) path=${url#git@github.com:} ;;
    ssh://git@github.com/*) path=${url#ssh://git@github.com/} ;;
    *) return 1 ;;
  esac
  path=${path%/}
  if [[ "$path" == *.git ]]; then
    path=${path%.git}
  fi
  [[ "$path" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || return 1
  printf '%s' "$path" | tr '[:upper:]' '[:lower:]'
}

verify_origin_push_target() {
  local url slug
  local -a fetch_urls=() push_urls=()
  while IFS= read -r url; do
    [[ -n "$url" ]] && fetch_urls+=("$url")
  done < <(git config --get-all remote.origin.url || true)
  while IFS= read -r url; do
    [[ -n "$url" ]] && push_urls+=("$url")
  done < <(git config --get-all remote.origin.pushurl || true)
  if ((${#fetch_urls[@]} == 0)); then
    fail 1 "Remote origin is missing; fetch and push must both target https://github.com/${FORK_REPO}.git."
  fi
  if ((${#fetch_urls[@]} != 1)); then
    fail 1 "Remote origin must have exactly one fetch URL for ${FORK_REPO}; found ${#fetch_urls[@]}."
  fi
  if ((${#push_urls[@]} > 1)); then
    fail 1 "Remote origin must have exactly one push URL for ${FORK_REPO}; found ${#push_urls[@]}."
  fi
  if ! slug=$(normalize_github_repo "${fetch_urls[0]}"); then
    fail 1 "Remote origin fetch URL is not a github.com URL for ${FORK_REPO}; refusing to run against an unverified remote."
  fi
  if [[ "$slug" != "$FORK_REPO" ]]; then
    fail 1 "Remote origin fetch URL resolves to ${slug}, not ${FORK_REPO}; refusing to sync outside the fork."
  fi
  if ((${#push_urls[@]} == 1)); then
    if ! slug=$(normalize_github_repo "${push_urls[0]}"); then
      fail 1 "Remote origin push URL is not a github.com URL for ${FORK_REPO}; refusing to push to an unverified remote."
    fi
    if [[ "$slug" != "$FORK_REPO" ]]; then
      fail 1 "Remote origin push URL resolves to ${slug}, not ${FORK_REPO}; refusing to push outside the fork."
    fi
  fi
}

push_with_guidance() {
  local label=$1
  shift
  local output rc
  if output=$(git push "$@" 2>&1); then
    return 0
  else
    rc=$?
  fi
  printf '%s\n' "$output" >&2
  if grep -qiE 'workflows permission|create or update workflow' <<< "$output"; then
    workflow_permission_fail "$label"
  fi
  return "$rc"
}

print_sync_recovery_commands() {
  if [[ -n "$SYNC_OLD" ]]; then
    printf 'git switch -c sync-recovery origin/%s\n' "$SYNC_BRANCH"
    printf 'git merge --no-ff origin/%s\n' "$BASE_BRANCH"
    printf 'git merge --no-ff origin/%s\n' "$MIRROR_BRANCH"
  else
    printf 'git switch -c sync-recovery origin/%s\n' "$BASE_BRANCH"
    printf 'git merge --no-ff origin/%s\n' "$MIRROR_BRANCH"
  fi
  printf '# Pick another new branch name if sync-recovery already exists.\n'
  printf '# Resolve each conflict, git add the resolved files, and finish each merge commit.\n'
  printf 'git push origin HEAD:%s\n' "$SYNC_BRANCH"
}

workflow_permission_fail() {
  local label=$1
  annotate error "GitHub rejected the ${label} push because GITHUB_TOKEN cannot create or update .github/workflows files. See the job summary for safe manual recovery steps."
  {
    printf '## Upstream sync: GitHub rejected workflow changes\n\n'
    printf 'Pushing `%s` failed because the push would create or update files under `.github/workflows/`. GitHub does not let `GITHUB_TOKEN` push workflow file changes: a workflow `permissions` block cannot grant the `workflows` permission, and this workflow is intentionally limited to that built-in token.\n\n' "$label"
    printf -- '- Upstream: `%s` `%s` at `%s`\n- Base branch: `%s`\n\n' "$UPSTREAM_REPO" "$UPSTREAM_BRANCH" "$UPSTREAM_SHA" "$BASE_BRANCH"
    printf 'The rejected branch was not updated, `%s` was not changed, and no pull request was created or edited by this run.\n\n' "$BASE_BRANCH"
    printf '### Recover manually\n\n'
    printf 'Use a maintainer credential allowed to change workflow files (such as an SSH key or a token with workflow scope).\n\n'
    printf '```sh\n'
    printf 'git fetch origin\n'
    printf 'git fetch %s %s\n' "$UPSTREAM_URL" "$UPSTREAM_BRANCH"
    printf 'git push origin FETCH_HEAD:refs/heads/%s\n' "$MIRROR_BRANCH"
    printf 'git fetch origin\n'
    print_sync_recovery_commands
    printf '```\n\n'
    printf 'An open pull request from `%s` to `%s` updates when `%s` is pushed; otherwise open one in `%s`: %s\n\n' "$SYNC_BRANCH" "$BASE_BRANCH" "$SYNC_BRANCH" "$FORK_REPO" "$MANUAL_PR_URL"
    printf 'Every later upstream change touching `.github/workflows` will need the same manual push unless a GitHub App token with the Workflows permission is configured separately; this workflow does not use such a token.\n'
  } >> "$SUMMARY_FILE"
  exit 4
}

conflict_fail() {
  local description=$1
  local -a conflict_files=()
  local line file
  while IFS= read -r line; do
    line=${line//$'\r'/}
    line=${line//\`/\'}
    line=${line//</(}
    line=${line//>/)}
    line=$(printf '%s' "$line" | tr -d '\000-\010\013-\037\177')
    [[ -n "$line" ]] && conflict_files+=("$line")
  done <<< "$MERGE_CONFLICTS"

  local conflict_summary="unknown"
  if ((${#conflict_files[@]} > 0)); then
    conflict_summary=$(IFS=,; printf '%s' "${conflict_files[*]:0:20}")
  fi
  annotate error "Upstream sync conflict while ${description}. Conflicted files: ${conflict_summary}. See the job summary for manual resolution steps and the pull request link."

  {
    printf '## Upstream sync: conflict needs manual resolution\n\n'
    printf 'While %s, Git reported conflicts. The mirror branch `%s` is at upstream `%s` (`%s`, %s; mirror %s), and the `%s` branch was not changed.\n\n' \
      "$description" "$MIRROR_BRANCH" "$UPSTREAM_BRANCH" "$UPSTREAM_SHA" "$UPSTREAM_REPO" "$MIRROR_STATUS" "$SYNC_BRANCH"
    printf '### Conflicted files\n\n'
    local shown=0
    for file in "${conflict_files[@]}"; do
      ((shown < 50)) || break
      printf -- '- `%s`\n' "$file"
      shown=$((shown + 1))
    done
    if ((${#conflict_files[@]} > 50)); then
      printf -- '- ... and %d more\n' "$((${#conflict_files[@]} - 50))"
    fi
    printf '\n### Resolve manually\n\n'
    printf 'The upstream mirror branch `%s` already contains the latest upstream commit. Create a new local recovery branch, resolve the merges, and push it to `%s`; the workflow never force-pushes or overwrites `%s`.\n\n' \
      "$MIRROR_BRANCH" "$SYNC_BRANCH" "$SYNC_BRANCH"
    printf '```sh\n'
    printf 'git fetch origin\n'
    print_sync_recovery_commands
    printf '```\n\n'
    printf 'If no open pull request exists yet, open one from `%s` to `%s` in `%s` (not `%s`):\n\n' \
      "$SYNC_BRANCH" "$BASE_BRANCH" "$FORK_REPO" "$UPSTREAM_REPO"
    printf '%s\n\n' "$MANUAL_PR_URL"
    printf 'An existing pull request from `%s` to `%s` updates when `%s` is pushed. The workflow does not auto-merge, publish, push upstream, or change repository settings.\n' \
      "$SYNC_BRANCH" "$BASE_BRANCH" "$SYNC_BRANCH"
  } >> "$SUMMARY_FILE"
  exit 2
}

pr_unavailable() {
  local message=$1 existing_pr_url=${2:-}
  annotate error "${message} Open the pull request manually: ${MANUAL_PR_URL}"
  {
    printf '## Upstream sync: automatic pull request unavailable\n\n'
    printf '%s\n\n' "$message"
    printf 'The sync work is ready on `%s` (mirror `%s`: %s; sync `%s`: %s). Create or update the pull request manually in `%s` with base `%s` and head `%s` (not in `%s`):\n\n' \
      "$SYNC_BRANCH" "$MIRROR_BRANCH" "$MIRROR_STATUS" "$SYNC_BRANCH" "$SYNC_STATUS" "$FORK_REPO" "$BASE_BRANCH" "$SYNC_BRANCH" "$UPSTREAM_REPO"
    printf '%s\n\n' "$MANUAL_PR_URL"
    if [[ -n "$existing_pr_url" ]]; then
      printf 'Existing pull request: %s\n\n' "$existing_pr_url"
    fi
    printf 'If the error is that GitHub Actions is not permitted to create or approve pull requests, a repository admin can enable **Settings > Actions > General > Workflow permissions > Allow GitHub Actions to create and approve pull requests**. Enabling it lets any workflow granted `pull-requests: write` create and approve pull requests, so review branch protections and workflow permissions first. This workflow never changes repository settings or enables auto-merge.\n'
  } >> "$SUMMARY_FILE"
  exit 3
}

validate_branch_layout() {
  if [[ "$MIRROR_BRANCH" == "$BASE_BRANCH" || "$SYNC_BRANCH" == "$BASE_BRANCH" || "$MIRROR_BRANCH" == "$SYNC_BRANCH" ]]; then
    fail 1 "Refusing unsafe branch layout: base=${BASE_BRANCH}, mirror=${MIRROR_BRANCH}, sync=${SYNC_BRANCH} must be distinct."
  fi
}

for command in git jq; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "sync-upstream: missing required command: ${command}" >&2
    exit 1
  fi
done

validate_branch_layout

if ! REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null); then
  fail 1 "Run sync-upstream.sh inside the fork's git checkout."
fi
cd "$REPO_ROOT"
verify_origin_push_target

log "Fetching fork branches from origin (${FORK_REPO})"
if ! git fetch --no-tags --prune --quiet origin "+refs/heads/*:refs/remotes/origin/*"; then
  fail 1 "Could not fetch fork branches from origin."
fi

MAIN_REF="refs/remotes/origin/${BASE_BRANCH}"
MIRROR_REF="refs/remotes/origin/${MIRROR_BRANCH}"
SYNC_REF="refs/remotes/origin/${SYNC_BRANCH}"
MAIN_SHA=$(get_commit "$MAIN_REF")
if [[ -z "$MAIN_SHA" ]]; then
  fail 1 "Branch ${BASE_BRANCH} was not found on origin."
fi
MIRROR_OLD=$(get_commit "$MIRROR_REF")
SYNC_OLD=$(get_commit "$SYNC_REF")

if ! UPSTREAM_INFO=$(git ls-remote --symref "$UPSTREAM_URL" HEAD 2>/dev/null); then
  fail 1 "Could not read HEAD from upstream ${UPSTREAM_REPO}."
fi
UPSTREAM_BRANCH=$(awk '$1 == "ref:" && $3 == "HEAD" { sub("^refs/heads/", "", $2); print $2; exit }' <<< "$UPSTREAM_INFO")
if [[ -z "$UPSTREAM_BRANCH" || ! "$UPSTREAM_BRANCH" =~ ^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$ || "$UPSTREAM_BRANCH" == *..* ]]; then
  fail 1 "Could not determine a safe default branch name from upstream ${UPSTREAM_REPO}."
fi
if ! git fetch --no-tags --force --quiet "$UPSTREAM_URL" "+refs/heads/${UPSTREAM_BRANCH}:refs/remotes/upstream-sync/upstream-head"; then
  fail 1 "Could not fetch upstream ${UPSTREAM_REPO} branch ${UPSTREAM_BRANCH}."
fi
UPSTREAM_SHA=$(get_commit "refs/remotes/upstream-sync/upstream-head")
if [[ -z "$UPSTREAM_SHA" ]]; then
  fail 1 "Fetched upstream commit for ${UPSTREAM_REPO} ${UPSTREAM_BRANCH} is missing."
fi
UPSTREAM_SUBJECT=$(sanitize_text "$(git show -s --format=%s "$UPSTREAM_SHA")")
[[ -n "$UPSTREAM_SUBJECT" ]] || UPSTREAM_SUBJECT="(no subject)"
UPSTREAM_SHORT=${UPSTREAM_SHA:0:12}

log "Upstream ${UPSTREAM_REPO} ${UPSTREAM_BRANCH} is at ${UPSTREAM_SHORT}"

MIRROR_STATUS="unchanged"
if [[ "$MIRROR_OLD" != "$UPSTREAM_SHA" ]]; then
  log "Updating mirror branch ${MIRROR_BRANCH} to ${UPSTREAM_SHORT}"
  push_args=(--quiet)
  if [[ -n "$MIRROR_OLD" ]]; then
    push_args+=(--force-with-lease="refs/heads/${MIRROR_BRANCH}:${MIRROR_OLD}")
  fi
  if ! push_with_guidance "mirror branch ${MIRROR_BRANCH}" "${push_args[@]}" origin "${UPSTREAM_SHA}:refs/heads/${MIRROR_BRANCH}"; then
    fail 1 "Could not update mirror branch ${MIRROR_BRANCH} in ${FORK_REPO}." \
      "Check that the workflow has contents: write permission for this fork and that branch rules allow the mirror branch to be updated."
  fi
  git update-ref "$MIRROR_REF" "$UPSTREAM_SHA"
  MIRROR_STATUS="updated"
fi

SYNC_STATUS="unchanged"
MAIN_TREE=$(ref_tree "$MAIN_SHA")
CURRENT="$MAIN_SHA"
if [[ -n "$SYNC_OLD" ]]; then
  CURRENT="$SYNC_OLD"
  if git merge-base --is-ancestor "$SYNC_OLD" "$MAIN_SHA"; then
    CURRENT="$MAIN_SHA"
  fi
fi

if ! git merge-base --is-ancestor "$MAIN_SHA" "$CURRENT"; then
  log "Merging ${BASE_BRANCH} (${MAIN_SHA:0:12}) into ${SYNC_BRANCH}"
  if merge_commit_trees "$CURRENT" "$MAIN_SHA"; then
    MAIN_MERGE_MESSAGE=$(printf 'ci: Merge %s into %s\n\nFork %s %s at %s.' \
      "$BASE_BRANCH" "$SYNC_BRANCH" "$FORK_REPO" "$BASE_BRANCH" "$MAIN_SHA")
    CURRENT=$(create_merge_commit "$MERGE_TREE" "$CURRENT" "$MAIN_SHA" "$MAIN_MERGE_MESSAGE")
  else
    merge_rc=$?
    if ((merge_rc == 1)); then
      conflict_fail "merging ${FORK_REPO} ${BASE_BRANCH} (${MAIN_SHA:0:12}) into ${SYNC_BRANCH}"
    fi
    fail 1 "Could not merge ${BASE_BRANCH} into ${SYNC_BRANCH} (git merge-tree exited ${merge_rc})."
  fi
fi

if ! git merge-base --is-ancestor "$UPSTREAM_SHA" "$CURRENT"; then
  log "Merging upstream ${UPSTREAM_REPO} ${UPSTREAM_BRANCH} (${UPSTREAM_SHORT}) into ${SYNC_BRANCH}"
  if merge_commit_trees "$CURRENT" "$UPSTREAM_SHA"; then
    UPSTREAM_MERGE_MESSAGE=$(printf 'ci: Sync upstream %s (%s)\n\nUpstream %s %s at %s: %s' \
      "$UPSTREAM_REPO" "$UPSTREAM_SHORT" "$UPSTREAM_REPO" "$UPSTREAM_BRANCH" "$UPSTREAM_SHA" "$UPSTREAM_SUBJECT")
    CURRENT=$(create_merge_commit "$MERGE_TREE" "$CURRENT" "$UPSTREAM_SHA" "$UPSTREAM_MERGE_MESSAGE")
  else
    merge_rc=$?
    if ((merge_rc == 1)); then
      conflict_fail "merging upstream ${UPSTREAM_REPO} ${UPSTREAM_BRANCH} (${UPSTREAM_SHORT}) into ${SYNC_BRANCH}"
    fi
    fail 1 "Could not merge upstream ${UPSTREAM_REPO} into ${SYNC_BRANCH} (git merge-tree exited ${merge_rc})."
  fi
fi

CURRENT_TREE=$(ref_tree "$CURRENT")
if [[ "$CURRENT_TREE" == "$MAIN_TREE" ]]; then
  log "No changes to sync; no pull request created or updated."
  {
    printf '## Upstream sync: no changes\n\n'
    printf -- '- Upstream `%s` `%s` at `%s` (%s)\n' "$UPSTREAM_REPO" "$UPSTREAM_BRANCH" "$UPSTREAM_SHA" "$UPSTREAM_SUBJECT"
    printf -- '- Mirror branch `%s`: %s\n' "$MIRROR_BRANCH" "$MIRROR_STATUS"
    printf -- '- No pull request was created or updated.\n'
  } >> "$SUMMARY_FILE"
  exit 0
fi

if [[ "$CURRENT" != "$SYNC_OLD" ]]; then
  if [[ -n "$SYNC_OLD" ]] && ! git merge-base --is-ancestor "$SYNC_OLD" "$CURRENT"; then
    fail 1 "Refusing to update ${SYNC_BRANCH}: the generated commit is not a fast-forward of the existing branch."
  fi
  log "Updating sync branch ${SYNC_BRANCH} to ${CURRENT:0:12}"
  if ! push_with_guidance "sync branch ${SYNC_BRANCH}" --quiet origin "${CURRENT}:refs/heads/${SYNC_BRANCH}"; then
    fail 1 "Could not update sync branch ${SYNC_BRANCH} in ${FORK_REPO}." \
      "Check that the workflow has contents: write permission and that branch rules allow pull requests from ${SYNC_BRANCH}."
  fi
  git update-ref "$SYNC_REF" "$CURRENT"
  SYNC_STATUS="updated"
fi

PR_BODY=$(cat <<EOF
Automated sync of \`${UPSTREAM_REPO}\` default branch \`${UPSTREAM_BRANCH}\` into this fork's \`${BASE_BRANCH}\`.

- Upstream commit: \`${UPSTREAM_SHA}\` (${UPSTREAM_SUBJECT})
- Upstream mirror branch: \`${MIRROR_BRANCH}\`
- Sync branch: \`${SYNC_BRANCH}\`

Review the diff and preserve fork-specific commits. This pull request is not auto-merged.

Workflows triggered by \`GITHUB_TOKEN\` do not run automatically for pushes or pull request updates from this workflow. Before merging, approve the pending workflow run or run CI manually with \`gh workflow run ci.yml --ref ${SYNC_BRANCH}\`.
EOF
)

if ! command -v gh >/dev/null 2>&1; then
  pr_unavailable "The GitHub CLI (gh) is not installed, so the pull request could not be managed automatically."
fi

PR_LIST_ARGS=(pr list --repo "$FORK_REPO" --state open --base "$BASE_BRANCH" --head "$SYNC_BRANCH" --limit 10 --json number,title,body,url,isCrossRepository,headRefName,baseRefName)
if ! PR_LIST_JSON=$(gh "${PR_LIST_ARGS[@]}"); then
  pr_unavailable "Could not list open pull requests in ${FORK_REPO} with GITHUB_TOKEN."
fi
if ! printf '%s' "$PR_LIST_JSON" | jq -e 'type == "array"' >/dev/null 2>&1; then
  pr_unavailable "Unexpected response while listing pull requests in ${FORK_REPO}."
fi
EXISTING_PR=$(printf '%s' "$PR_LIST_JSON" | jq -c --arg head "$SYNC_BRANCH" --arg base "$BASE_BRANCH" \
  '[.[] | select(.isCrossRepository == false and .headRefName == $head and .baseRefName == $base)] | .[0] // empty')

PR_ACTION="existing"
PR_URL=""
if [[ -n "$EXISTING_PR" ]]; then
  PR_NUMBER=$(printf '%s' "$EXISTING_PR" | jq -r '.number')
  PR_URL=$(printf '%s' "$EXISTING_PR" | jq -r '.url // empty')
  EXISTING_TITLE=$(printf '%s' "$EXISTING_PR" | jq -r '.title // ""')
  EXISTING_BODY=$(printf '%s' "$EXISTING_PR" | jq -r '.body // ""')
  [[ -n "$PR_URL" ]] || PR_URL="https://github.com/${FORK_REPO}/pull/${PR_NUMBER}"
  if [[ "$EXISTING_TITLE" != "$PR_TITLE" || "$EXISTING_BODY" != "$PR_BODY" ]]; then
    if ! PR_EDIT_OUTPUT=$(gh pr edit "$PR_NUMBER" --repo "$FORK_REPO" --title "$PR_TITLE" --body "$PR_BODY" 2>&1); then
      printf '%s\n' "$PR_EDIT_OUTPUT" >&2
      pr_unavailable "Could not update pull request #${PR_NUMBER} in ${FORK_REPO} with GITHUB_TOKEN (${PR_URL})." "$PR_URL"
    fi
    PR_ACTION="updated"
  fi
else
  PR_CREATE_ARGS=(pr create --repo "$FORK_REPO" --base "$BASE_BRANCH" --head "$SYNC_BRANCH" --title "$PR_TITLE" --body "$PR_BODY")
  if ! PR_CREATE_OUTPUT=$(gh "${PR_CREATE_ARGS[@]}" 2>&1); then
    printf '%s\n' "$PR_CREATE_OUTPUT" >&2
    pr_unavailable "Could not create a pull request in ${FORK_REPO} for ${SYNC_BRANCH} -> ${BASE_BRANCH} with GITHUB_TOKEN."
  fi
  PR_URL=$(printf '%s\n' "$PR_CREATE_OUTPUT" | grep -Eo 'https?://[^[:space:]]+/pull/[0-9]+' | tail -n 1 || true)
  PR_ACTION="created"
fi

if [[ -n "$PR_URL" ]]; then
  log "Pull request ${PR_ACTION}: ${PR_URL}"
else
  log "Pull request ${PR_ACTION}."
fi

{
  printf '## Upstream sync: pull request ready\n\n'
  printf -- '- Upstream `%s` `%s` at `%s` (%s)\n' "$UPSTREAM_REPO" "$UPSTREAM_BRANCH" "$UPSTREAM_SHA" "$UPSTREAM_SUBJECT"
  printf -- '- Mirror branch `%s`: %s\n' "$MIRROR_BRANCH" "$MIRROR_STATUS"
  printf -- '- Sync branch `%s`: %s\n' "$SYNC_BRANCH" "$SYNC_STATUS"
  if [[ -n "$PR_URL" ]]; then
    printf -- '- Pull request: %s (%s)\n' "$PR_URL" "$PR_ACTION"
  else
    printf -- '- Pull request: %s (see the workflow log for the URL)\n' "$PR_ACTION"
  fi
} >> "$SUMMARY_FILE"
