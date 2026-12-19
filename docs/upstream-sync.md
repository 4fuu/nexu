# Upstream sync

The fork `4fuu/nexu` receives updates from `huacnlee/nex` through a standalone workflow, `.github/workflows/sync-upstream.yml`, and `scripts/sync-upstream.sh`. It runs every day at 03:23 UTC (11:23 Asia/Hong_Kong), and can be started manually from `main` with `gh workflow run sync-upstream.yml --ref main` (or Actions > Sync upstream > Run workflow). The write-capable job runs only when `github.repository == '4fuu/nexu'` and `github.ref == 'refs/heads/main'`; a dispatch from any other repository, branch, or tag is skipped. Nothing is pushed to `huacnlee/nex`, auto-merged, published, or released by this workflow.

## Branch model

| Branch | Repository | Purpose |
| --- | --- | --- |
| `main` | `4fuu/nexu` | The customized fork branch. The sync workflow never pushes to it and never overwrites its commits. |
| `upstream` | `4fuu/nexu` | Exact mirror of the default branch of `huacnlee/nex`. The upstream default branch is resolved on every run with `git ls-remote --symref HEAD`, so it is not hardcoded to `main`. |
| `sync` | `4fuu/nexu` | Integration branch for a pull request from `sync` to this fork's `main`. It contains fork-specific commits plus merged upstream commits. Updates are fast-forward only; the workflow never force-pushes or overwrites commits added to `sync` manually. |
| pull request | `4fuu/nexu` | Created or updated from `sync` to `main` with an explicit `--repo 4fuu/nexu --base main --head sync`. It is never opened against `huacnlee/nex`. |

The sync script merges in object storage with `git merge-tree --write-tree` and creates merge commits with `git commit-tree`. It never checks out `sync` or upstream code into a worktree and never runs upstream scripts, hooks, or build files. Fork customizations stay on `main` and are merged into `sync` as parents; they are never replaced. The fork `4fuu/nexu`, upstream `huacnlee/nex`, branch names `main`/`upstream`/`sync`, and bot identity are fixed constants in the script; environment variables cannot redirect the target, and the script rejects any configuration where the mirror or sync branch collides with `main` or each other.

## What each run does

- **No upstream change:** if `main` already contains the upstream commit or the computed sync tree matches `main`, the run exits successfully and writes "no changes" to the job summary. It creates no pull request, comment, or branch update. The mirror branch is only pushed when its commit differs from upstream.
- **New upstream commits:** the `upstream` mirror is updated to the new upstream commit, upstream is merged into `sync` (starting from fork `main` when `sync` does not exist), and the pull request is created or updated. Repeated runs with the same state do not push commits, duplicate the pull request, or edit its title and body.
- **Fork `main` advances while a pull request is open:** the next run merges the new `main` into `sync` and fast-forwards the pull request branch, preserving the custom commits.
- **Squash or rebase merge of a previous sync pull request:** the next run compares the resulting sync tree with `main`. If they are identical, it reports no changes instead of creating a duplicate pull request.
- **Conflict:** the run exits with status 2, prints an error annotation, and writes the conflicted paths and copyable resolution commands to the job summary. The latest upstream is still available on the `upstream` mirror branch, while the existing `sync` branch and open pull request are left untouched. No conflicted merge commit and no force-push are produced.

### Manual conflict path

When the job summary reports a conflict, create a new local recovery branch, resolve the merges, and push it to `sync`. Do not use `git checkout -B` or reset an existing local branch. The `upstream` mirror branch already contains the latest upstream commit, so no upstream remote is required:

```sh
git fetch origin
# If sync already exists:
git switch -c sync-recovery origin/sync
git merge --no-ff origin/main
git merge --no-ff origin/upstream
# If sync does not exist yet:
# git switch -c sync-recovery origin/main
# git merge --no-ff origin/upstream
# Pick another new branch name if sync-recovery already exists.
# Resolve each conflict, git add the resolved files, and finish each merge commit.
git push origin HEAD:sync
```

Open a pull request from `sync` to `main` in `4fuu/nexu` when one is not open yet: <https://github.com/4fuu/nexu/compare/main...sync?expand=1>. Pushing `HEAD:sync` updates an existing pull request automatically, and the next workflow run reuses the manual resolution commit instead of recreating it.

### Workflow file changes rejected by GitHub

GitHub refuses pushes made with `GITHUB_TOKEN` that create or update files under `.github/workflows/`; a workflow `permissions` block cannot grant the `workflows` permission, and this workflow deliberately uses only the built-in token. When an upstream update touches `.github/workflows`, the mirror or sync push is rejected before the branch is updated. The script exits with status 4 and writes a recovery summary with the exact commands. Nothing in the fork is rewritten and no pull request is created or edited by that failed run.

Use a maintainer credential allowed to change workflow files, such as an SSH key or a token with `workflow` scope, to update the mirror and push a recovery branch to `sync`:

```sh
git fetch origin
git fetch https://github.com/huacnlee/nex.git main
git push origin FETCH_HEAD:refs/heads/upstream
git fetch origin
# Existing sync branch:
git switch -c sync-recovery origin/sync
git merge --no-ff origin/main
git merge --no-ff origin/upstream
# New sync branch:
# git switch -c sync-recovery origin/main
# git merge --no-ff origin/upstream
# Resolve conflicts, git add the resolved files, finish the merge commit, then:
git push origin HEAD:sync
```

After the push, an existing pull request updates automatically; otherwise open one from `sync` to `main` in `4fuu/nexu`. Later upstream changes to `.github/workflows` require the same manual step unless a GitHub App token with the Workflows permission is configured separately; this repository's workflow does not request, store, or expose such a token.

## Automatic pull requests and repository settings

The workflow only uses the built-in `GITHUB_TOKEN`; it needs no personal access token, GitHub App, environment secret, or signing key. It never references `NEX_UPDATE_KEY` or any signing material, and it does not modify repository settings. The following repository settings are relevant to an administrator.

### Administrator checklist

- [ ] **Enable the workflow after it lands on `main` if GitHub disables it.** Scheduled workflows in forked repositories and in public repositories without activity for 60 days are disabled automatically. In the repository's **Actions** tab, select **Sync upstream** and click **Enable workflow**, or run `gh workflow enable sync-upstream.yml`. Manual runs use the same workflow.
- [ ] **For automatic PR creation/updates, enable "Allow GitHub Actions to create and approve pull requests"** under **Settings > Actions > General > Workflow permissions** (`can_approve_pull_request_reviews`, currently `false`). This is optional: without it the workflow pushes `upstream` and `sync`, exits nonzero, and prints a manual PR link and instructions. Read the impact below before enabling.
- [ ] **Leave default workflow permissions at `read`** (the current fork setting). The sync job requests only `contents: write` and `pull-requests: write`; if an organization or enterprise policy blocks those scopes, allow them for this workflow or use the manual PR path. No new secrets or tokens are needed.
- [ ] **Do not block the generated `upstream` and `sync` branches with pull-request rules**, or give the workflow an exception. Keep review and required checks on `main`, do not add an Actions bypass, and do not enable auto-merge for sync PRs.
- [ ] **Approve or manually run CI for the sync PR** before merging, because `GITHUB_TOKEN` events do not reliably trigger `ci.yml` (see below).

### Settings and permission impact

1. **Settings > Actions > General > Workflow permissions > Allow GitHub Actions to create and approve pull requests** (`can_approve_pull_request_reviews`, currently `false` in this fork): automatic pull request creation with `GITHUB_TOKEN` fails while this is disabled, even with `pull-requests: write` in the job. The workflow still pushes the `upstream` and `sync` branches, then exits with status 3 and prints the manual pull request link and instructions in the job summary and error annotation. After a maintainer opens the pull request manually, later pushes to `sync` update it; alternatively, enabling the setting lets the workflow create and edit it automatically.
   - Impact of enabling: any workflow in this repository that is granted `pull-requests: write` can create and approve pull requests with `GITHUB_TOKEN`. An automated approval could satisfy branch-protection review requirements, so only enable it if you accept that automation risk and protect the default branch, the workflow files, and required reviews. This sync workflow never enables auto-merge or approves pull requests, but other workflows would gain that ability if granted the scope.
   - Default workflow permissions can stay at **Read repository contents and packages permissions** (`read`), which is the current fork setting. This workflow requests `contents: write` and `pull-requests: write` only for its sync job. If the repository is moved under an organization or enterprise policy that blocks those scopes, allow them for this workflow or use the manual pull request path.
2. **Branch protection or rulesets on `main`**: keep review and required checks enforced. Do not add an Actions bypass and do not enable auto-merge for sync pull requests. The workflow never pushes `main` and never merges the pull request; a maintainer merges it after review and CI. Avoid requiring pull requests on the generated `upstream` and `sync` branches or add a suitable exception, otherwise the workflow cannot update them.
3. **Actions permissions and scheduled workflow availability**: GitHub Actions is enabled for the fork (`enabled: true`, `allowed_actions: all`). The workflow uses only `actions/checkout@v4` and the runner's preinstalled `git`, `gh`, and `jq`; no additional Actions access or third-party action permission is required. If GitHub disables the workflow because the repository is a fork or becomes inactive, re-enable **Sync upstream** in the Actions tab (or with `gh workflow enable sync-upstream.yml`). Scheduled runs may be delayed at busy times; use manual `workflow_dispatch` when an immediate sync is needed.
4. **No new secrets or environments**: do not add release signing secrets, `NEX_UPDATE_KEY`, or deployment secrets to this workflow. It only grants `contents: write` and `pull-requests: write` to `GITHUB_TOKEN`. The top-level workflow permission is `contents: read`, the checkout uses `persist-credentials: false`, and the job is pinned to `4fuu/nexu` at `refs/heads/main`. Handling upstream `.github/workflows` changes manually avoids requesting a broader token; see above.

## GITHUB_TOKEN and CI limitations

Events caused by `GITHUB_TOKEN` are subject to GitHub's recursion protection: pushes made by the workflow do not trigger `push` workflows, and pull request events created or updated by `GITHUB_TOKEN` may wait for approval instead of running automatically. A sync pull request therefore cannot be assumed to have CI from its creation, and pushes to `sync` or `upstream` do not trigger `ci.yml`.

Before merging a sync pull request, a maintainer with write access should approve any pending workflow run for the pull request or run CI manually against the `sync` branch:

```sh
gh workflow run ci.yml --ref sync
```

CI also runs on the push to `main` after a maintainer merges the pull request. The workflow itself never approves, merges, releases, or pushes to `huacnlee/nex`. When merging the sync workflow changes themselves, the existing release workflow may build packages on the push to `main`; that is its normal non-tag behavior and does not publish a release.

## Safety properties

- The PR target is pinned to this fork (`--repo 4fuu/nexu --base main --head sync`); it never uses the fork's default PR target, which can point at the parent repository `huacnlee/nex`.
- Before any write, the script resolves `git remote get-url --all origin` and `git remote get-url --push --all origin`; each must return exactly one HTTPS or SSH URL for `github.com/4fuu/nexu`. This catches `insteadOf`/`pushInsteadOf` rewrites as well as running in the parent repository, wrong push URLs, local or file URLs, and multiple URLs. Tests assert rejection without any ref or PR changes, and every `gh` call names this fork.
- The upstream is fetched over its public HTTPS URL and is never configured as a push remote. Tests assert that upstream refs are unchanged.
- Only `4fuu/nexu` at `refs/heads/main` may run the write-capable job (`if: github.repository == '4fuu/nexu' && github.ref == 'refs/heads/main'`), and the checkout explicitly uses `ref: main`. A manual dispatch from another branch containing upstream code is skipped rather than executed with a write token.
- The script refuses a non-fast-forward update of `sync`; only the `upstream` mirror uses a lease-protected replacement when upstream itself changes its head.
- The workflow runs serially (`concurrency: upstream-sync`, `cancel-in-progress: false`), so overlapping runs cannot race the branch updates.

## Local verification

The simulated-repository tests isolate local bare upstream and fork repositories at the transport layer (a fake SSH command for the fork and an upstream-only URL mapping) so production validation still resolves real GitHub URLs and rejects file URLs. They do not call GitHub or modify repository settings. They cover no changes, repeated runs, normal merge and pull request update, fork `main` advancing, upstream default branch resolution, target isolation, wrong push URLs, parent fetch URLs, file URLs, multiple URLs, `pushInsteadOf` rewrite rejection, branch collisions, conflicts plus safe new recovery branches, squash merges, the manual pull request fallback when automatic PR creation is unavailable, and GitHub rejecting workflow-file changes on both mirror and sync pushes with actionable recovery guidance.

```sh
python3 tests/test_sync_upstream.py -v
```

The script requires `bash`, `git` with `merge-tree --write-tree` (Git 2.38 or newer), `jq`, and `gh` in the workflow environment. The simulated tests additionally require `python3`.
