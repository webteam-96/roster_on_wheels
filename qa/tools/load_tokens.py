"""Writes qa/tmp/load-tokens.json (one token per role) for the k6 run. Gitignored."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from apiclient import token
from qaenv import ROOT
(ROOT / "qa/tmp/load-tokens.json").write_text(json.dumps({**{r: token(r) for r in ("club_admin", "district_admin", "super_admin")}, "ag": token("QA_AG1"), "member": token("QA_MEM1")}))
print("tokens ready")
