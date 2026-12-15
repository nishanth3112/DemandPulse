"""Entry point for the public demo on Streamlit Community Cloud.

The real dashboard snapshot comes from the dunnhumby data and is not public, so the hosted app
builds the synthetic demo once per server process and shows that. The dashboard marks it as
invented data. Locally, run `src/demandpulse/app/main.py` instead to see the real snapshot.
"""

import os
import runpy
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).parent
# Community Cloud's docs do not say whether it installs this project or only its dependencies.
sys.path.insert(0, str(ROOT / "src"))

import streamlit as st  # noqa: E402

from demandpulse.app.snapshot import APP_DATA_ENV  # noqa: E402
from demandpulse.demo import run_demo  # noqa: E402


@st.cache_resource(show_spinner="Building the demo data. This happens once, on the first visit.")
def demo_snapshot() -> str:
    # The default 40 stores built in about 4 s at a 480 MB peak locally; DuckDB is capped at 1 GB.
    root = Path(tempfile.mkdtemp(prefix="demandpulse-demo-"))
    return str(run_demo(root, threads=2, memory_limit="1GB").app_dir)


os.environ[APP_DATA_ENV] = demo_snapshot()
runpy.run_path(str(ROOT / "src/demandpulse/app/main.py"), run_name="__main__")
