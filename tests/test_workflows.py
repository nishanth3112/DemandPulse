"""Guards on the ingest workflow, which holds a write role on the data bucket."""

import re
from pathlib import Path

import yaml

WORKFLOW = Path(__file__).resolve().parents[1] / ".github" / "workflows" / "ingest-iowa.yml"
PINNED = re.compile(r"[\w.-]+/[\w.-]+@[0-9a-f]{40}")


def load():
    return yaml.safe_load(WORKFLOW.read_text())


def steps():
    return load()["jobs"]["ingest"]["steps"]


def test_runs_only_when_started_by_hand():
    workflow = load()
    # PyYAML reads the bare key `on` as the boolean True.
    assert set(workflow[True]) == {"workflow_dispatch"}


def test_the_token_can_assume_the_role_but_cannot_write_the_repo():
    workflow = load()
    assert workflow["permissions"] == {"contents": "read"}
    assert workflow["jobs"]["ingest"]["permissions"] == {"contents": "read", "id-token": "write"}


def test_one_run_at_a_time_and_a_running_ingest_is_never_cancelled():
    assert load()["concurrency"]["cancel-in-progress"] is False


def test_third_party_actions_are_pinned_to_a_commit():
    for uses in (s["uses"] for s in steps() if "uses" in s):
        if not uses.startswith("actions/"):
            assert PINNED.fullmatch(uses), uses


def test_inputs_and_secrets_reach_the_shell_only_through_env():
    for step in steps():
        assert "${{" not in step.get("run", ""), step.get("name")


def index_of(predicate):
    return next(i for i, s in enumerate(steps()) if predicate(s))


def test_no_package_install_runs_once_the_role_credentials_exist():
    all_steps = steps()
    creds = index_of(lambda s: "configure-aws-credentials" in s.get("uses", ""))
    assert index_of(lambda s: "uv sync" in s.get("run", "")) < creds
    for step in all_steps[creds + 1 :]:
        run = step.get("run", "")
        for banned in ("uv sync", "pip install", "uv add"):
            assert banned not in run, step.get("name")
        for line in run.splitlines():
            if "uv run" in line:
                assert "--no-sync" in line, line


def test_a_failing_ingest_is_not_hidden_by_the_pipe_to_tee():
    step = next(s for s in steps() if "demandpulse run" in s.get("run", ""))
    assert "set -euo pipefail" in step["run"]


def test_the_job_ends_before_the_role_session_does():
    assert load()["jobs"]["ingest"]["timeout-minutes"] <= 60


def test_the_concurrency_group_is_ingest_iowa():
    assert load()["concurrency"]["group"] == "ingest-iowa"


def test_gold_is_built_after_the_ingest_with_its_failures_visible():
    names = [s.get("name", "") for s in steps()]
    assert names.index("Build Iowa Gold") > names.index("Ingest, build Silver and check quality")
    gold = next(s for s in steps() if s.get("name") == "Build Iowa Gold")
    assert "uv run --no-sync demandpulse iowa-gold build" in gold["run"]


def test_every_step_that_pipes_to_tee_keeps_pipefail():
    for step in steps():
        if "| tee" in step.get("run", ""):
            assert "set -euo pipefail" in step["run"], step.get("name")


def test_duckdb_extensions_are_fetched_before_the_role_credentials_exist():
    runs = [s.get("run", "") for s in steps()]
    creds = index_of(lambda s: "configure-aws-credentials" in s.get("uses", ""))
    for extension in ("httpfs", "aws"):
        fetch = next(i for i, run in enumerate(runs) if f"install_extension('{extension}')" in run)
        assert fetch < creds, extension
