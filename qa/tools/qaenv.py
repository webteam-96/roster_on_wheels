"""Reads qa/.env (gitignored). Credentials never go into results, file names or committed files."""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
ENV = dict(l.strip().split("=", 1) for l in (ROOT / "qa" / ".env").read_text().splitlines() if "=" in l and not l.startswith("#"))
import os
BASE = os.environ.get("QA_BASE") or ENV["QA_BASE"]  # QA_BASE=http://127.0.0.1:5080 runs the tools on the local stack
ROLES = {"super_admin": "SA", "district_admin": "DA", "ag": "AG", "club_admin": "CA"}
def creds(role):
    k = ROLES.get(role, role)
    return ENV[k + "_EMAIL"], ENV[k + "_PASSWORD"]
