from pathlib import Path

from streamlit.testing.v1 import AppTest

from demandpulse.app.snapshot import APP_DATA_ENV

ENTRY = Path(__file__).parents[1] / "streamlit_app.py"


def test_the_public_entry_builds_the_demo_and_labels_it(monkeypatch):
    # The entry overwrites the variable; setenv makes monkeypatch restore it afterwards.
    monkeypatch.setenv(APP_DATA_ENV, "set-by-the-entry")
    at = AppTest.from_file(str(ENTRY), default_timeout=300).run()
    assert not at.exception
    assert at.title[0].value == "Executive overview"
    assert [i for i in at.info if "Demo data" in i.value]
