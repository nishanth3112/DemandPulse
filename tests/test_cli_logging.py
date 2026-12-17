import json

import pytest

from demandpulse import cli


def _failing_command(tmp_path, *flags):
    # Gold validate on an empty lake fails fast, which exercises the failure-logging path.
    return [
        "--local-root", str(tmp_path), *flags, "gold", "validate",
        "--source-glob", "fixture", "--work-dir", str(tmp_path / "work"),
    ]  # fmt: skip


def test_cli_logs_json_lines_with_the_command_duration_on_stderr(tmp_path, capsys):
    with pytest.raises(FileNotFoundError):
        cli.main(_failing_command(tmp_path, "--log-format", "json"))
    lines = [json.loads(x) for x in capsys.readouterr().err.splitlines() if x.startswith("{")]
    messages = [x["message"] for x in lines]
    assert "command gold started" in messages
    assert any(m.startswith("command gold failed after") for m in messages)


def test_a_failing_command_is_logged_and_the_error_propagates(tmp_path, capsys):
    with pytest.raises(FileNotFoundError, match="build Gold first"):
        cli.main(_failing_command(tmp_path))
    assert "command gold failed after" in capsys.readouterr().err


def test_a_successful_command_logs_its_duration(capsys):
    assert cli.main(["--log-format", "json", "sources"]) == 0
    lines = [json.loads(x) for x in capsys.readouterr().err.splitlines() if x.startswith("{")]
    messages = [x["message"] for x in lines]
    assert "command sources started" in messages
    assert any(m.startswith("command sources finished in") for m in messages)
