#!/usr/bin/env python3
"""Simulated-repository tests for scripts/sync-upstream.sh.

The tests build local bare upstream/fork repositories and a fake `gh` CLI,
then run the same sync script that .github/workflows/sync-upstream.yml uses.
Run with: python3 tests/test_sync_upstream.py -v
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import unittest
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SYNC_SCRIPT = REPO_ROOT / "scripts" / "sync-upstream.sh"
FORK_SLUG = "4fuu/nexu"
UPSTREAM_SLUG = "huacnlee/nex"

FAKE_GH_SCRIPT = r'''#!/usr/bin/env python3
import json
import os
import sys
from pathlib import Path

LOG = Path(os.environ["FAKE_GH_LOG"])
STATE = Path(os.environ["FAKE_GH_STATE"])

args = sys.argv[1:]
LOG.parent.mkdir(parents=True, exist_ok=True)
with LOG.open("a", encoding="utf-8") as fh:
    fh.write(json.dumps({"args": args}) + "\n")


def fail(message, code=1):
    sys.stderr.write(message + "\n")
    sys.exit(code)


def load_state():
    if not STATE.exists():
        return {"next_number": 1, "prs": []}
    return json.loads(STATE.read_text(encoding="utf-8"))


def save_state(state):
    STATE.write_text(json.dumps(state, indent=2), encoding="utf-8")


def parse_flags(tokens):
    opts = {}
    positionals = []
    i = 0
    while i < len(tokens):
        token = tokens[i]
        if token.startswith("--"):
            if "=" in token:
                key, value = token.split("=", 1)
                opts[key] = value
                i += 1
            else:
                if i + 1 >= len(tokens):
                    fail(f"missing value for {token}", 2)
                opts[token] = tokens[i + 1]
                i += 2
        else:
            positionals.append(token)
            i += 1
    return opts, positionals


if len(args) >= 2 and args[0] == "pr" and args[1] == "list":
    opts, _ = parse_flags(args[2:])
    repo = opts.get("--repo")
    state = load_state()
    wanted_state = opts.get("--state", "open")
    fields = [f for f in opts.get("--json", "").split(",") if f]
    if not fields:
        fail("gh pr list needs --json in this fake", 2)
    matches = []
    for pr in state.get("prs", []):
        if repo and pr.get("repo") != repo:
            continue
        if wanted_state != "all" and pr.get("state") != wanted_state:
            continue
        if opts.get("--base") and pr.get("base") != opts["--base"]:
            continue
        if opts.get("--head") and pr.get("head") != opts["--head"]:
            continue
        matches.append(pr)
    limit = int(opts.get("--limit", "30"))
    matches = matches[:limit]
    values = {
        "number": lambda pr: pr["number"],
        "title": lambda pr: pr["title"],
        "body": lambda pr: pr["body"],
        "url": lambda pr: pr["url"],
        "isCrossRepository": lambda pr: pr.get("is_cross_repository", False),
        "headRefName": lambda pr: pr["head"],
        "baseRefName": lambda pr: pr["base"],
    }
    out = []
    for pr in matches:
        out.append({field: values[field](pr) for field in fields if field in values})
    print(json.dumps(out))
    sys.exit(0)

if len(args) >= 2 and args[0] == "pr" and args[1] == "create":
    opts, _ = parse_flags(args[2:])
    if os.environ.get("FAKE_GH_FAIL_CREATE"):
        fail(os.environ["FAKE_GH_FAIL_CREATE"], 1)
    repo = opts.get("--repo")
    base = opts.get("--base")
    head = opts.get("--head")
    title = opts.get("--title")
    body = opts.get("--body")
    if not repo or not base or not head or title is None or body is None:
        fail("gh pr create missing required flags in this fake", 2)
    state = load_state()
    number = state.get("next_number", 1)
    state["next_number"] = number + 1
    url = f"https://github.com/{repo}/pull/{number}"
    state.setdefault("prs", []).append({
        "number": number,
        "repo": repo,
        "base": base,
        "head": head,
        "state": "open",
        "title": title,
        "body": body,
        "url": url,
        "is_cross_repository": False,
    })
    save_state(state)
    print(url)
    sys.exit(0)

if len(args) >= 2 and args[0] == "pr" and args[1] == "edit":
    tokens = args[2:]
    if not tokens or not tokens[0].isdigit():
        fail("gh pr edit needs a PR number in this fake", 2)
    number = int(tokens[0])
    opts, _ = parse_flags(tokens[1:])
    repo = opts.get("--repo")
    state = load_state()
    for pr in state.get("prs", []):
        if pr["number"] == number and (not repo or pr["repo"] == repo):
            if "--title" in opts:
                pr["title"] = opts["--title"]
            if "--body" in opts:
                pr["body"] = opts["--body"]
            save_state(state)
            print(pr["url"])
            sys.exit(0)
    fail(f"pull request #{number} not found in {repo}", 1)

fail(f"unsupported fake gh command: {' '.join(args)}", 2)
'''


@dataclass
class SyncRun:
    returncode: int
    stdout: str
    stderr: str
    summary: str
    gh_calls: list[list[str]]

    def calls(self, subcommand: str) -> list[list[str]]:
        return [args for args in self.gh_calls if len(args) >= 2 and args[:2] == ["pr", subcommand]]


class Scenario:
    def __init__(self, testcase: "SyncUpstreamTests", name: str, upstream_default: str = "main"):
        self.t = testcase
        self.name = name
        self.upstream_default = upstream_default
        self.root = testcase.tmp / name
        self.root.mkdir(parents=True, exist_ok=True)
        self.upstream_bare = self.root / "upstream.git"
        self.fork_bare = self.root / "fork.git"
        self.upstream_work = self.root / "upstream-work"
        self.fork_work = self.root / "fork-work"
        self.runner = self.root / "runner"
        self.summary_path = self.root / "summary.md"
        self.summary_path.write_text("", encoding="utf-8")
        self.gh_log = self.root / "gh.log"
        self.gh_state = self.root / "gh-state.json"
        self.gh_state.write_text(json.dumps({"next_number": 1, "prs": []}), encoding="utf-8")

        self.env = testcase.base_env.copy()
        self.env.update({
            "GITHUB_STEP_SUMMARY": str(self.summary_path),
            "FAKE_GH_LOG": str(self.gh_log),
            "FAKE_GH_STATE": str(self.gh_state),
            "GIT_SSH_COMMAND": str(testcase.fake_ssh),
            "FAKE_SSH_FORK": str(self.fork_bare),
            "FAKE_SSH_UPSTREAM": str(self.upstream_bare),
        })
        testcase.add_instead_of("https://github.com/huacnlee/nex.git", self.upstream_bare)

        self.t.git(self.t.tmp, "init", "--bare", "-q", "-b", upstream_default, str(self.upstream_bare))
        self.t.git(self.t.tmp, "init", "--bare", "-q", "-b", "main", str(self.fork_bare))
        self.t.init_work(self.upstream_work, upstream_default)
        (self.upstream_work / "shared.txt").write_text("line one\nline two\nline three\n", encoding="utf-8")
        (self.upstream_work / "upstream-only.txt").write_text("upstream base\n", encoding="utf-8")
        self.t.git(self.upstream_work, "add", "-A")
        self.t.git(self.upstream_work, "commit", "-q", "-m", "upstream: Add initial files")
        self.t.git(self.upstream_work, "remote", "add", "origin", str(self.upstream_bare))
        self.t.git(self.upstream_work, "push", "-q", "-u", "origin", upstream_default)
        self.upstream_base = self.t.git(self.upstream_work, "rev-parse", "HEAD").stdout.strip()

        if upstream_default != "main":
            self.upstream_main_decoy = self.make_upstream_branch("main", "decoy-main.txt", "decoy main\n")
        else:
            self.upstream_main_decoy = None
        self.upstream_sync_decoy = self.make_upstream_branch("sync", "decoy-sync.txt", "decoy sync\n")

        self.t.git(self.t.tmp, "clone", "-q", str(self.upstream_bare), str(self.fork_work))
        self.t.configure_work(self.fork_work)
        self.t.git(self.fork_work, "switch", "-q", "-C", "main")
        (self.fork_work / "fork-only.txt").write_text("fork customization\n", encoding="utf-8")
        self.t.git(self.fork_work, "add", "-A")
        self.t.git(self.fork_work, "commit", "-q", "-m", "fork: Keep local customization")
        self.fork_custom = self.t.git(self.fork_work, "rev-parse", "HEAD").stdout.strip()
        self.t.git(self.fork_work, "remote", "add", "fork", str(self.fork_bare))
        self.t.git(self.fork_work, "push", "-q", "fork", "main:main")

        self.t.git(self.t.tmp, "clone", "-q", str(self.fork_bare), str(self.runner))
        self.t.configure_work(self.runner)
        self.t.git(self.runner, "remote", "set-url", "origin", "git@github.com:4fuu/nexu.git")

    def make_upstream_branch(self, branch: str, filename: str, content: str) -> str:
        self.t.git(self.upstream_work, "switch", "-q", "-c", branch)
        (self.upstream_work / filename).write_text(content, encoding="utf-8")
        self.t.git(self.upstream_work, "add", "-A")
        self.t.git(self.upstream_work, "commit", "-q", "-m", f"upstream: Add {branch} marker")
        self.t.git(self.upstream_work, "push", "-q", "origin", branch)
        sha = self.t.git(self.upstream_work, "rev-parse", "HEAD").stdout.strip()
        self.t.git(self.upstream_work, "switch", "-q", self.upstream_default)
        return sha

    def advance_upstream(self, files: dict[str, str], message: str = "upstream: Update") -> str:
        self.t.git(self.upstream_work, "switch", "-q", self.upstream_default)
        for relative, content in files.items():
            path = self.upstream_work / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
        self.t.git(self.upstream_work, "add", "-A")
        self.t.git(self.upstream_work, "commit", "-q", "-m", message)
        self.t.git(self.upstream_work, "push", "-q", "origin", self.upstream_default)
        return self.t.git(self.upstream_work, "rev-parse", "HEAD").stdout.strip()

    def advance_fork_main(self, files: dict[str, str], message: str) -> str:
        clone = self.root / f"main-edit-{len(list(self.root.glob('main-edit-*')))}"
        self.t.git(self.t.tmp, "clone", "-q", str(self.fork_bare), str(clone))
        self.t.configure_work(clone)
        for relative, content in files.items():
            path = clone / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
        self.t.git(clone, "add", "-A")
        self.t.git(clone, "commit", "-q", "-m", message)
        self.t.git(clone, "push", "-q", "origin", "main")
        return self.t.git(clone, "rev-parse", "HEAD").stdout.strip()

    def resolve_sync_conflict(self, resolved_files: dict[str, str], message: str = "ci: Resolve upstream sync conflict") -> str:
        clone = self.root / "resolver"
        if clone.exists():
            shutil.rmtree(clone)
        self.t.git(self.t.tmp, "clone", "-q", str(self.fork_bare), str(clone))
        self.t.configure_work(clone)
        self.t.git(clone, "fetch", "-q", "origin")
        self.t.git(clone, "switch", "-q", "-c", "sync-recovery", "origin/main")
        merge = self.t.git(clone, "merge", "--no-ff", "--no-edit", "origin/upstream", check=False)
        if merge.returncode == 0:
            self.t.fail("expected the simulated manual merge to conflict")
        for relative, content in resolved_files.items():
            (clone / relative).write_text(content, encoding="utf-8")
        self.t.git(clone, "add", "-A")
        self.t.git(clone, "commit", "-q", "-m", message)
        self.t.git(clone, "push", "-q", "origin", "HEAD:sync")
        return self.t.git(clone, "rev-parse", "HEAD").stdout.strip()

    def run_sync(self, extra_env: dict[str, str] | None = None) -> SyncRun:
        self.summary_path.write_text("", encoding="utf-8")
        if self.gh_log.exists():
            self.gh_log.unlink()
        env = self.env.copy()
        if extra_env:
            env.update(extra_env)
        proc = subprocess.run(
            ["bash", str(SYNC_SCRIPT)],
            cwd=str(self.runner),
            env=env,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        calls = []
        if self.gh_log.exists():
            for line in self.gh_log.read_text(encoding="utf-8").splitlines():
                if line.strip():
                    calls.append(json.loads(line)["args"])
        return SyncRun(proc.returncode, proc.stdout, proc.stderr, self.summary_path.read_text(encoding="utf-8"), calls)

    def pr_state(self) -> dict:
        return json.loads(self.gh_state.read_text(encoding="utf-8"))

    def set_pr_state(self, number: int, state: str) -> None:
        data = self.pr_state()
        for pr in data["prs"]:
            if pr["number"] == number:
                pr["state"] = state
        self.gh_state.write_text(json.dumps(data, indent=2), encoding="utf-8")

    def ref(self, bare: Path, ref: str) -> str | None:
        proc = self.t.git_bare(bare, "rev-parse", "--verify", "--quiet", f"{ref}^{{commit}}", check=False)
        return proc.stdout.strip() if proc.returncode == 0 else None

    def is_ancestor(self, bare: Path, older: str, newer: str) -> bool:
        return self.t.git_bare(bare, "merge-base", "--is-ancestor", older, newer, check=False).returncode == 0

    def file_at(self, bare: Path, ref: str, path: str) -> str:
        return self.t.git_bare(bare, "show", f"{ref}:{path}").stdout

    def snapshot_refs(self, bare: Path) -> tuple[str, list[str]]:
        head = self.t.git_bare(bare, "symbolic-ref", "-q", "HEAD", check=False).stdout.strip()
        refs = sorted(self.t.git_bare(bare, "show-ref", check=False).stdout.splitlines())
        return head, refs


class SyncUpstreamTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="nexu-sync-test-"))
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.gitconfig = self.tmp / "gitconfig"
        self.gitconfig.write_text(
            "[user]\n\tname = Nexu Test\n\temail = nexu-test@example.com\n"
            "[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n",
            encoding="utf-8",
        )
        fake_bin = self.tmp / "bin"
        fake_bin.mkdir()
        fake_gh = fake_bin / "gh"
        fake_gh.write_text(FAKE_GH_SCRIPT, encoding="utf-8")
        fake_gh.chmod(0o755)
        self.fake_ssh = self.tmp / "fake-ssh"
        self.fake_ssh.write_text(
            """#!/bin/sh
service=""
for arg in "$@"; do
  case "$arg" in
    git-upload-pack*|git-receive-pack*) service=$arg ;;
  esac
done
if [ -z "$service" ]; then
  echo "fake-ssh: unsupported ssh command: $*" >&2
  exit 128
fi
case "$service" in
  *4fuu/nexu.git*) target=${FAKE_SSH_FORK:-} ;;
  *huacnlee/nex.git*) target=${FAKE_SSH_UPSTREAM:-} ;;
  *) echo "fake-ssh: unexpected repository: $service" >&2; exit 128 ;;
esac
if [ -z "$target" ]; then
  echo "fake-ssh: missing target for: $service" >&2
  exit 128
fi
command=${service%% *}
exec "$command" "$target"
""",
            encoding="utf-8",
        )
        self.fake_ssh.chmod(0o755)

        env = os.environ.copy()
        for key in list(env):
            if key.startswith("GIT_CONFIG_KEY_") or key.startswith("GIT_CONFIG_VALUE_"):
                env.pop(key, None)
            if key in {"GIT_CONFIG_COUNT", "GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_AUTHOR_DATE",
                       "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL", "GIT_COMMITTER_DATE"}:
                env.pop(key, None)
        env.update({
            "GIT_CONFIG_GLOBAL": str(self.gitconfig),
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_TERMINAL_PROMPT": "0",
            "LC_ALL": "C",
            "PATH": f"{fake_bin}:{env.get('PATH', '')}",
        })
        self.base_env = env

    def add_instead_of(self, prefix: str, target: Path) -> None:
        with self.gitconfig.open("a", encoding="utf-8") as fh:
            fh.write(f'\n[url "file://{target}"]\n\tinsteadOf = {prefix}\n')

    def git(self, cwd: Path, *args: str, check: bool = True) -> subprocess.CompletedProcess:
        proc = subprocess.run(
            ["git", *args],
            cwd=str(cwd),
            env=self.base_env,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        if check and proc.returncode != 0:
            self.fail(
                f"git {' '.join(args)} failed in {cwd} (exit {proc.returncode})\n"
                f"stdout:\n{proc.stdout}\nstderr:\n{proc.stderr}"
            )
        return proc

    def git_bare(self, bare: Path, *args: str, check: bool = True) -> subprocess.CompletedProcess:
        return self.git(self.tmp, "--git-dir", str(bare), *args, check=check)

    def configure_work(self, workdir: Path) -> None:
        self.git(workdir, "config", "user.name", "Nexu Test")
        self.git(workdir, "config", "user.email", "nexu-test@example.com")
        self.git(workdir, "config", "commit.gpgsign", "false")

    def init_work(self, workdir: Path, branch: str) -> None:
        self.git(self.tmp, "init", "-q", "-b", branch, str(workdir))
        self.configure_work(workdir)

    def assert_all_gh_calls_target_fork(self, run: SyncRun) -> None:
        for args in run.gh_calls:
            repo_values = [args[i + 1] for i, item in enumerate(args[:-1]) if item == "--repo"]
            self.assertEqual(repo_values, [FORK_SLUG], f"gh call must target the fork exactly once: {args}")
            self.assertNotIn(UPSTREAM_SLUG, args, f"gh call must never target upstream as a repository argument: {args}")

    def assert_option(self, args: list[str], option: str, expected: str) -> None:
        self.assertIn(option, args, f"missing {option}: {args}")
        self.assertEqual(args[args.index(option) + 1], expected, f"unexpected {option}: {args}")

    def test_no_changes_is_silent_and_idempotent(self) -> None:
        scenario = Scenario(self, "no-changes")
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)
        fork_main_before = scenario.ref(scenario.fork_bare, "refs/heads/main")

        first = scenario.run_sync()
        self.assertEqual(first.returncode, 0, first.stderr + first.stdout)
        self.assertIn("no changes", first.summary)
        self.assertEqual(first.gh_calls, [], "no-change sync must not call gh")
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), fork_main_before)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), scenario.upstream_base)
        self.assertIsNone(scenario.ref(scenario.fork_bare, "refs/heads/sync"))
        self.assertEqual(scenario.pr_state()["prs"], [])

        refs_after_first = scenario.snapshot_refs(scenario.fork_bare)
        second = scenario.run_sync()
        self.assertEqual(second.returncode, 0, second.stderr + second.stdout)
        self.assertIn("no changes", second.summary)
        self.assertEqual(second.gh_calls, [])
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), refs_after_first)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

    def test_normal_merge_repeat_update_and_fork_advance(self) -> None:
        scenario = Scenario(self, "normal")
        upstream_one = scenario.advance_upstream(
            {"upstream-only.txt": "upstream base\nupstream one\n", "upstream-new.txt": "new upstream file\n"},
            "upstream: Add first feature",
        )
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)

        first = scenario.run_sync()
        self.assertEqual(first.returncode, 0, first.stderr + first.stdout)
        self.assert_all_gh_calls_target_fork(first)
        self.assertIn("pull request ready", first.summary)
        self.assertEqual(len(first.calls("create")), 1)
        self.assertEqual(len(first.calls("list")), 1)
        self.assertEqual(len(first.calls("edit")), 0)
        create_args = first.calls("create")[0]
        self.assert_option(create_args, "--base", "main")
        self.assert_option(create_args, "--head", "sync")

        state = scenario.pr_state()
        self.assertEqual(len(state["prs"]), 1)
        pr = state["prs"][0]
        self.assertEqual(pr["repo"], FORK_SLUG)
        self.assertEqual(pr["base"], "main")
        self.assertEqual(pr["head"], "sync")
        self.assertEqual(pr["state"], "open")
        self.assertEqual(pr["title"], "ci: Sync upstream huacnlee/nex")
        self.assertIn(upstream_one, pr["body"])
        self.assertIn("gh workflow run ci.yml --ref sync", pr["body"])
        self.assertIn("not auto-merged", pr["body"])

        sync_one = scenario.ref(scenario.fork_bare, "refs/heads/sync")
        self.assertIsNotNone(sync_one)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_one)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), scenario.fork_custom)
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, scenario.fork_custom, sync_one))
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, upstream_one, sync_one))
        self.assertEqual(scenario.file_at(scenario.fork_bare, "refs/heads/sync", "fork-only.txt"), "fork customization\n")
        self.assertEqual(scenario.file_at(scenario.fork_bare, "refs/heads/sync", "upstream-new.txt"), "new upstream file\n")
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

        fork_refs_one = scenario.snapshot_refs(scenario.fork_bare)
        pr_one_copy = dict(pr)
        second = scenario.run_sync()
        self.assertEqual(second.returncode, 0, second.stderr + second.stdout)
        self.assert_all_gh_calls_target_fork(second)
        self.assertEqual(second.calls("create"), [])
        self.assertEqual(second.calls("edit"), [])
        self.assertEqual(len(second.calls("list")), 1)
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_refs_one)
        self.assertEqual(scenario.pr_state()["prs"], [pr_one_copy])

        fork_two = scenario.advance_fork_main({"fork-second.txt": "second custom change\n"}, "fork: Add another customization")
        third = scenario.run_sync()
        self.assertEqual(third.returncode, 0, third.stderr + third.stdout)
        self.assert_all_gh_calls_target_fork(third)
        self.assertEqual(third.calls("create"), [])
        self.assertEqual(third.calls("edit"), [])
        sync_two = scenario.ref(scenario.fork_bare, "refs/heads/sync")
        self.assertNotEqual(sync_two, sync_one)
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, sync_one, sync_two))
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, fork_two, sync_two))
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, upstream_one, sync_two))
        self.assertEqual(scenario.file_at(scenario.fork_bare, "refs/heads/sync", "fork-second.txt"), "second custom change\n")
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), fork_two)
        self.assertEqual(scenario.pr_state()["prs"], [pr_one_copy])

        upstream_two = scenario.advance_upstream(
            {"upstream-only.txt": "upstream base\nupstream one\nupstream two\n"},
            "upstream: Add second feature",
        )
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)
        fourth = scenario.run_sync()
        self.assertEqual(fourth.returncode, 0, fourth.stderr + fourth.stdout)
        self.assert_all_gh_calls_target_fork(fourth)
        self.assertEqual(fourth.calls("create"), [])
        self.assertEqual(len(fourth.calls("edit")), 1)
        edit_args = fourth.calls("edit")[0]
        self.assert_option(edit_args, "--repo", FORK_SLUG)
        self.assertTrue(edit_args[2].isdigit())
        self.assertEqual(edit_args[2], "1")
        self.assertNotIn("--base", edit_args)
        self.assertNotIn("--head", edit_args)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_two)
        sync_three = scenario.ref(scenario.fork_bare, "refs/heads/sync")
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, sync_two, sync_three))
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, upstream_two, sync_three))
        state = scenario.pr_state()
        self.assertEqual(len(state["prs"]), 1)
        self.assertEqual(state["prs"][0]["number"], 1)
        self.assertIn(upstream_two, state["prs"][0]["body"])
        self.assertEqual(state["prs"][0]["body"].count(upstream_two), 1)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

        final_refs = scenario.snapshot_refs(scenario.fork_bare)
        fifth = scenario.run_sync()
        self.assertEqual(fifth.returncode, 0, fifth.stderr + fifth.stdout)
        self.assertEqual(fifth.calls("create"), [])
        self.assertEqual(fifth.calls("edit"), [])
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), final_refs)

    def test_target_isolation_and_upstream_default_branch(self) -> None:
        scenario = Scenario(self, "isolation", upstream_default="trunk")
        upstream_one = scenario.advance_upstream(
            {"upstream-only.txt": "upstream base\nfrom trunk\n"},
            "upstream: Advance trunk",
        )
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)

        run = scenario.run_sync()
        self.assertEqual(run.returncode, 0, run.stderr + run.stdout)
        self.assert_all_gh_calls_target_fork(run)
        self.assertEqual(len(run.calls("create")), 1)
        create_args = run.calls("create")[0]
        self.assert_option(create_args, "--base", "main")
        self.assert_option(create_args, "--head", "sync")
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_one)
        sync_sha = scenario.ref(scenario.fork_bare, "refs/heads/sync")
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, upstream_one, sync_sha))
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, scenario.fork_custom, sync_sha))
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)
        self.assertEqual(scenario.ref(scenario.upstream_bare, "refs/heads/sync"), scenario.upstream_sync_decoy)
        self.assertEqual(scenario.ref(scenario.upstream_bare, "refs/heads/main"), scenario.upstream_main_decoy)
        # The fork mirror must track upstream's default branch (trunk), not its main branch.
        fork_mirror_sha = scenario.ref(scenario.fork_bare, "refs/heads/upstream")
        self.assertEqual(fork_mirror_sha, upstream_one)
        self.assertNotEqual(fork_mirror_sha, scenario.upstream_main_decoy)
        self.assertIn("trunk", scenario.pr_state()["prs"][0]["body"])
        self.assertNotIn("upstream `main`", scenario.pr_state()["prs"][0]["body"])
        self.assertIn(FORK_SLUG, scenario.pr_state()["prs"][0]["url"])

    def test_conflict_reports_manual_path_and_preserves_existing_sync(self) -> None:
        scenario = Scenario(self, "conflict")
        (scenario.fork_work / "shared.txt").write_text("line one\nfork-custom\nline three\n", encoding="utf-8")
        self.git(scenario.fork_work, "add", "-A")
        self.git(scenario.fork_work, "commit", "-q", "-m", "fork: Customize shared line")
        self.git(scenario.fork_work, "push", "-q", "fork", "main:main")
        fork_main = self.git(scenario.fork_work, "rev-parse", "HEAD").stdout.strip()
        upstream_one = scenario.advance_upstream(
            {"shared.txt": "line one\nupstream-change\nline three\n"},
            "upstream: Change shared line",
        )
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)

        first = scenario.run_sync()
        self.assertEqual(first.returncode, 2, first.stderr + first.stdout)
        self.assertIn("conflict", first.summary)
        self.assertIn("shared.txt", first.summary)
        self.assertIn("git switch -c sync-recovery origin/main", first.summary)
        self.assertIn("git merge --no-ff origin/upstream", first.summary)
        self.assertIn("git push origin HEAD:sync", first.summary)
        self.assertNotIn("checkout -B", first.summary)
        self.assertIn(f"https://github.com/{FORK_SLUG}/compare/main...sync?expand=1", first.summary)
        self.assertIn("::error::", first.stdout)
        self.assertEqual(first.gh_calls, [])
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_one)
        self.assertIsNone(scenario.ref(scenario.fork_bare, "refs/heads/sync"))
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), fork_main)
        self.assertEqual(scenario.pr_state()["prs"], [])
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

        manual_sha = scenario.resolve_sync_conflict(
            {"shared.txt": "line one\nfork-custom + upstream\nline three\n"},
        )
        second = scenario.run_sync()
        self.assertEqual(second.returncode, 0, second.stderr + second.stdout)
        self.assert_all_gh_calls_target_fork(second)
        self.assertEqual(len(second.calls("create")), 1)
        self.assertEqual(second.calls("edit"), [])
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/sync"), manual_sha)
        self.assertEqual(
            scenario.file_at(scenario.fork_bare, "refs/heads/sync", "shared.txt"),
            "line one\nfork-custom + upstream\nline three\n",
        )
        self.assertEqual(len(scenario.pr_state()["prs"]), 1)
        pr_snapshot = scenario.pr_state()["prs"][0]

        upstream_two = scenario.advance_upstream(
            {"shared.txt": "line one\nupstream-second\nline three\n"},
            "upstream: Change shared line again",
        )
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)
        third = scenario.run_sync()
        self.assertEqual(third.returncode, 2, third.stderr + third.stdout)
        self.assertIn("conflict", third.summary)
        self.assertIn("shared.txt", third.summary)
        self.assertIn("git switch -c sync-recovery origin/sync", third.summary)
        self.assertIn("git merge --no-ff origin/main", third.summary)
        self.assertIn("git merge --no-ff origin/upstream", third.summary)
        self.assertIn("git push origin HEAD:sync", third.summary)
        self.assertNotIn("checkout -B", third.summary)
        self.assertEqual(third.gh_calls, [])
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/sync"), manual_sha)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), fork_main)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_two)
        self.assertEqual(scenario.pr_state()["prs"], [pr_snapshot])
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

    def test_refuses_unverified_origin_urls_without_writing(self) -> None:
        scenario = Scenario(self, "wrong-origin")
        scenario.advance_upstream({"upstream-new.txt": "new upstream file\n"}, "upstream: Add feature")
        fork_before = scenario.snapshot_refs(scenario.fork_bare)
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)
        fork_ssh = f"git@github.com:{FORK_SLUG}.git"
        parent_ssh = f"git@github.com:{UPSTREAM_SLUG}.git"

        def set_origin_urls(fetch_urls: list[str], push_urls: list[str]) -> None:
            self.git(scenario.runner, "config", "--unset-all", "remote.origin.url", check=False)
            self.git(scenario.runner, "config", "--unset-all", "remote.origin.pushurl", check=False)
            for fetch_url in fetch_urls:
                self.git(scenario.runner, "config", "--add", "remote.origin.url", fetch_url)
            for push_url in push_urls:
                self.git(scenario.runner, "config", "--add", "remote.origin.pushurl", push_url)

        cases = [
            ("wrong pushurl", [fork_ssh], [parent_ssh], "push URL resolves to huacnlee/nex"),
            ("parent fetch url", [parent_ssh], [fork_ssh], "fetch URL resolves to huacnlee/nex"),
        ]
        for label, fetch_urls, push_urls, message in cases:
            with self.subTest(label):
                set_origin_urls(fetch_urls, push_urls)
                run = scenario.run_sync()
                self.assertNotEqual(run.returncode, 0, run.stdout + run.stderr)
                self.assertIn(message, run.summary)
                self.assertIn(FORK_SLUG, run.summary)
                self.assertEqual(run.gh_calls, [])
                self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_before)
                self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

        file_url = f"file://{scenario.fork_bare}"
        set_origin_urls([file_url], [file_url])
        local_run = scenario.run_sync()
        self.assertNotEqual(local_run.returncode, 0)
        self.assertIn("does not resolve to a github.com URL", local_run.summary)
        self.assertEqual(local_run.gh_calls, [])
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_before)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

        set_origin_urls([fork_ssh, "git@github.com:other/nexu.git"], [fork_ssh])
        multi_fetch = scenario.run_sync()
        self.assertNotEqual(multi_fetch.returncode, 0)
        self.assertIn("exactly one fetch URL", multi_fetch.summary)
        self.assertEqual(multi_fetch.gh_calls, [])
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_before)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

        set_origin_urls([fork_ssh], [fork_ssh, "git@github.com:other/nexu.git"])
        multi_push = scenario.run_sync()
        self.assertNotEqual(multi_push.returncode, 0)
        self.assertIn("exactly one push URL", multi_push.summary)
        self.assertEqual(multi_push.gh_calls, [])
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_before)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

    def test_refuses_push_instead_of_rewrite_without_writing(self) -> None:
        scenario = Scenario(self, "push-instead-of")
        scenario.advance_upstream({"upstream-new.txt": "new upstream file\n"}, "upstream: Add feature")
        fork_before = scenario.snapshot_refs(scenario.fork_bare)
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)
        fetch_url = f"https://github.com/{FORK_SLUG}.git"
        self.git(scenario.runner, "remote", "set-url", "origin", fetch_url)
        self.git(
            self.tmp,
            "config",
            "--global",
            f"url.https://github.com/{UPSTREAM_SLUG}.pushInsteadOf",
            f"https://github.com/{FORK_SLUG}",
        )
        self.assertEqual(self.git(scenario.runner, "remote", "get-url", "--all", "origin").stdout.strip(), fetch_url)
        self.assertEqual(
            self.git(scenario.runner, "remote", "get-url", "--push", "--all", "origin").stdout.strip(),
            f"https://github.com/{UPSTREAM_SLUG}.git",
        )

        run = scenario.run_sync()
        self.assertNotEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertIn("push URL resolves to huacnlee/nex", run.summary)
        self.assertIn(FORK_SLUG, run.summary)
        self.assertEqual(run.gh_calls, [])
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_before)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

    def test_refuses_colliding_branch_layout(self) -> None:
        scenario = Scenario(self, "branch-collision")
        fork_before = scenario.snapshot_refs(scenario.fork_bare)
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)
        source = SYNC_SCRIPT.read_text(encoding="utf-8")
        old = 'SYNC_BRANCH="sync"'
        self.assertIn(old, source)
        collision_script = scenario.root / "branch-collision-sync.sh"
        collision_script.write_text(source.replace(old, 'SYNC_BRANCH="main"', 1), encoding="utf-8")
        proc = subprocess.run(
            ["bash", str(collision_script)],
            cwd=str(scenario.runner),
            env=scenario.env,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("Refusing unsafe branch layout", scenario.summary_path.read_text(encoding="utf-8"))
        self.assertIn("must be distinct", proc.stdout + proc.stderr)
        self.assertFalse(scenario.gh_log.exists())
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_before)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

    def install_workflow_reject_hook(self, scenario: Scenario) -> Path:
        hook = scenario.fork_bare / "hooks" / "pre-receive"
        hook.write_text(
            """#!/bin/sh
status=0
while read old new ref; do
  if [ "$old" = "0000000000000000000000000000000000000000" ]; then
    base=refs/heads/main
  else
    base="$old"
  fi
  if git diff --name-only "$base" "$new" 2>/dev/null | grep -q '^\\.github/workflows/'; then
    echo "refusing to allow a GitHub App to create or update workflow .github/workflows/ci.yml without workflows permission" >&2
    status=1
  fi
done
exit $status
""",
            encoding="utf-8",
        )
        hook.chmod(0o755)
        return hook

    def test_workflow_change_rejected_on_mirror_gives_recovery_guidance(self) -> None:
        scenario = Scenario(self, "workflow-mirror-reject")
        initial = scenario.run_sync()
        self.assertEqual(initial.returncode, 0, initial.stderr + initial.stdout)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), scenario.upstream_base)
        self.assertIsNone(scenario.ref(scenario.fork_bare, "refs/heads/sync"))

        upstream_two = scenario.advance_upstream(
            {".github/workflows/ci.yml": "name: CI\n", "upstream-only.txt": "upstream base\nupdated\n"},
            "upstream: Add workflow",
        )
        fork_before = scenario.snapshot_refs(scenario.fork_bare)
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)
        hook = self.install_workflow_reject_hook(scenario)

        rejected = scenario.run_sync()
        self.assertEqual(rejected.returncode, 4, rejected.stderr + rejected.stdout)
        self.assertIn("GitHub rejected workflow changes", rejected.summary)
        self.assertIn("`workflows` permission", rejected.summary)
        self.assertIn("GITHUB_TOKEN", rejected.summary)
        self.assertIn(".github/workflows", rejected.summary)
        self.assertIn(f"git fetch https://github.com/{UPSTREAM_SLUG}.git main", rejected.summary)
        self.assertIn("git push origin FETCH_HEAD:refs/heads/upstream", rejected.summary)
        self.assertIn("git switch -c sync-recovery origin/main", rejected.summary)
        self.assertIn("git merge --no-ff origin/upstream", rejected.summary)
        self.assertIn("git push origin HEAD:sync", rejected.summary)
        self.assertNotIn("checkout -B", rejected.summary)
        self.assertIn(f"https://github.com/{FORK_SLUG}/compare/main...sync?expand=1", rejected.summary)
        self.assertIn("refusing to allow a GitHub App", rejected.stderr)
        self.assertEqual(rejected.gh_calls, [])
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_before)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)
        self.assertEqual(scenario.pr_state()["prs"], [])

        hook.unlink()
        recovery = scenario.root / "workflow-recovery"
        self.git(self.tmp, "clone", "-q", str(scenario.fork_bare), str(recovery))
        self.configure_work(recovery)
        self.git(recovery, "fetch", "-q", "origin")
        self.git(recovery, "fetch", "-q", str(scenario.upstream_bare), "main")
        self.git(recovery, "push", "-q", "origin", "FETCH_HEAD:refs/heads/upstream")
        self.git(recovery, "fetch", "-q", "origin")
        self.git(recovery, "switch", "-q", "-c", "sync-recovery", "origin/main")
        self.git(recovery, "merge", "--no-ff", "-m", "ci: Sync upstream", "origin/upstream")
        self.git(recovery, "push", "-q", "origin", "HEAD:sync")
        recovered_sync = self.git(recovery, "rev-parse", "HEAD").stdout.strip()

        resumed = scenario.run_sync()
        self.assertEqual(resumed.returncode, 0, resumed.stderr + resumed.stdout)
        self.assert_all_gh_calls_target_fork(resumed)
        self.assertEqual(len(resumed.calls("create")), 1)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_two)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/sync"), recovered_sync)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), scenario.fork_custom)
        self.assertEqual(scenario.file_at(scenario.fork_bare, "refs/heads/sync", ".github/workflows/ci.yml"), "name: CI\n")
        self.assertEqual(len(scenario.pr_state()["prs"]), 1)

    def test_workflow_change_rejected_on_sync_gives_existing_sync_guidance(self) -> None:
        scenario = Scenario(self, "workflow-sync-reject")
        upstream_one = scenario.advance_upstream({"upstream-new.txt": "feature\n"}, "upstream: Add feature")
        first = scenario.run_sync()
        self.assertEqual(first.returncode, 0, first.stderr + first.stdout)
        sync_one = scenario.ref(scenario.fork_bare, "refs/heads/sync")
        self.assertEqual(len(scenario.pr_state()["prs"]), 1)
        pr_before = scenario.pr_state()["prs"][0]

        upstream_two = scenario.advance_upstream(
            {".github/workflows/ci.yml": "name: CI\n"},
            "upstream: Add workflow",
        )
        # Simulate a maintainer with workflow permission updating the mirror first.
        self.git(scenario.upstream_work, "push", "-q", str(scenario.fork_bare), f"{upstream_two}:refs/heads/upstream")
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_two)
        hook = self.install_workflow_reject_hook(scenario)
        fork_before = scenario.snapshot_refs(scenario.fork_bare)
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)

        rejected = scenario.run_sync()
        self.assertEqual(rejected.returncode, 4, rejected.stderr + rejected.stdout)
        self.assertIn("GitHub rejected workflow changes", rejected.summary)
        self.assertIn("git switch -c sync-recovery origin/sync", rejected.summary)
        self.assertIn("git merge --no-ff origin/main", rejected.summary)
        self.assertIn("git merge --no-ff origin/upstream", rejected.summary)
        self.assertIn("git push origin HEAD:sync", rejected.summary)
        self.assertNotIn("checkout -B", rejected.summary)
        self.assertEqual(rejected.gh_calls, [])
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/sync"), sync_one)
        self.assertEqual(scenario.snapshot_refs(scenario.fork_bare), fork_before)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)
        self.assertEqual(scenario.pr_state()["prs"], [pr_before])
        hook.unlink()

    def test_auto_pr_unavailable_gives_manual_link_and_recovers(self) -> None:
        scenario = Scenario(self, "pr-unavailable")
        upstream_one = scenario.advance_upstream(
            {"upstream-new.txt": "new upstream file\n"},
            "upstream: Add feature",
        )
        upstream_before = scenario.snapshot_refs(scenario.upstream_bare)
        permission_error = "GraphQL: GitHub Actions is not permitted to create or approve pull requests. (createPullRequest)"

        failed = scenario.run_sync({"FAKE_GH_FAIL_CREATE": permission_error})
        self.assertEqual(failed.returncode, 3, failed.stderr + failed.stdout)
        self.assertIn("automatic pull request unavailable", failed.summary)
        manual_url = f"https://github.com/{FORK_SLUG}/compare/main...sync?expand=1"
        self.assertIn(manual_url, failed.summary)
        self.assertIn(manual_url, failed.stdout)
        self.assertIn("Allow GitHub Actions to create and approve pull requests", failed.summary)
        self.assertIn("review branch protections", failed.summary)
        self.assertIn("never changes repository settings", failed.summary)
        self.assertIn(permission_error, failed.stderr)
        self.assertEqual(len(failed.calls("create")), 1)
        self.assert_all_gh_calls_target_fork(failed)
        create_args = failed.calls("create")[0]
        self.assert_option(create_args, "--base", "main")
        self.assert_option(create_args, "--head", "sync")
        sync_sha = scenario.ref(scenario.fork_bare, "refs/heads/sync")
        self.assertIsNotNone(sync_sha)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_one)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), scenario.fork_custom)
        self.assertEqual(scenario.pr_state()["prs"], [])
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

        recovered = scenario.run_sync()
        self.assertEqual(recovered.returncode, 0, recovered.stderr + recovered.stdout)
        self.assert_all_gh_calls_target_fork(recovered)
        self.assertEqual(len(recovered.calls("create")), 1)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/sync"), sync_sha)
        state = scenario.pr_state()
        self.assertEqual(len(state["prs"]), 1)
        self.assertEqual(state["prs"][0]["number"], 1)
        self.assertEqual(state["prs"][0]["repo"], FORK_SLUG)
        self.assertIn(upstream_one, state["prs"][0]["body"])
        self.assertIn("pull request ready", recovered.summary)
        self.assertEqual(scenario.snapshot_refs(scenario.upstream_bare), upstream_before)

    def test_squash_merged_sync_is_not_recreated(self) -> None:
        scenario = Scenario(self, "squash")
        upstream_one = scenario.advance_upstream(
            {"upstream-new.txt": "new upstream file\n"},
            "upstream: Add feature",
        )
        first = scenario.run_sync()
        self.assertEqual(first.returncode, 0, first.stderr + first.stdout)
        self.assertEqual(len(scenario.pr_state()["prs"]), 1)
        sync_one = scenario.ref(scenario.fork_bare, "refs/heads/sync")

        squash_work = scenario.root / "squash-merge"
        self.git(self.tmp, "clone", "-q", str(scenario.fork_bare), str(squash_work))
        self.configure_work(squash_work)
        self.git(squash_work, "fetch", "-q", "origin", "sync")
        self.git(squash_work, "merge", "--squash", "-q", "origin/sync")
        self.git(squash_work, "commit", "-q", "-m", "ci: Sync upstream huacnlee/nex (#1)")
        self.git(squash_work, "push", "-q", "origin", "main")
        main_two = self.git(squash_work, "rev-parse", "HEAD").stdout.strip()
        scenario.set_pr_state(1, "merged")

        after_squash = scenario.run_sync()
        self.assertEqual(after_squash.returncode, 0, after_squash.stderr + after_squash.stdout)
        self.assertIn("no changes", after_squash.summary)
        self.assertEqual(after_squash.gh_calls, [])
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), main_two)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/sync"), sync_one)
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/upstream"), upstream_one)
        self.assertEqual(len(scenario.pr_state()["prs"]), 1)

        upstream_two = scenario.advance_upstream(
            {"upstream-second.txt": "second upstream file\n"},
            "upstream: Add second feature",
        )
        next_run = scenario.run_sync()
        self.assertEqual(next_run.returncode, 0, next_run.stderr + next_run.stdout)
        self.assert_all_gh_calls_target_fork(next_run)
        self.assertEqual(next_run.calls("edit"), [])
        self.assertEqual(len(next_run.calls("create")), 1)
        state = scenario.pr_state()
        self.assertEqual(len(state["prs"]), 2)
        self.assertEqual(state["prs"][1]["number"], 2)
        self.assertEqual(state["prs"][1]["base"], "main")
        self.assertEqual(state["prs"][1]["head"], "sync")
        self.assertIn(upstream_two, state["prs"][1]["body"])
        sync_two = scenario.ref(scenario.fork_bare, "refs/heads/sync")
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, sync_one, sync_two))
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, upstream_two, sync_two))
        self.assertTrue(scenario.is_ancestor(scenario.fork_bare, main_two, sync_two))
        self.assertEqual(scenario.file_at(scenario.fork_bare, "refs/heads/sync", "upstream-second.txt"), "second upstream file\n")
        self.assertEqual(scenario.ref(scenario.fork_bare, "refs/heads/main"), main_two)


if __name__ == "__main__":
    unittest.main()
