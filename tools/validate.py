#!/usr/bin/env python3
"""Validate data/pqc-status.json, data/changelog.json and data/latest-update.json (no dependencies).
Usage: python3 tools/validate.py            # structure + reference checks
       python3 tools/validate.py --links    # also HEAD/GET every source URL
"""
import json, re, sys, datetime, urllib.request
ROOT = __file__.rsplit("/tools/", 1)[0]
errors, warns = [], []
def err(m): errors.append(m)
def warn(m): warns.append(m)
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
def is_date(s):
    if not isinstance(s, str) or not DATE.match(s): return False
    try: datetime.date.fromisoformat(s); return True
    except ValueError: return False
def is_url(u): return isinstance(u, str) and re.match(r"^https?://", u)

d = json.load(open(f"{ROOT}/data/pqc-status.json"))
cl = json.load(open(f"{ROOT}/data/changelog.json"))
for k in ["meta", "stages", "statuses", "vulnerabilities", "algorithms", "chains", "rows"]:
    if k not in d: err(f"missing top-level key: {k}")
if not is_date(d["meta"].get("last_updated")): err("meta.last_updated must be YYYY-MM-DD")
stages = {s["id"] for s in d["stages"]}
statuses = {s["id"] for s in d["statuses"]}
vulns = {v["id"] for v in d["vulnerabilities"]}
algos = {a["id"] for a in d["algorithms"]}
chains = {c["id"] for c in d["chains"]}
if len(algos) != len(d["algorithms"]): err("duplicate algorithm id")
if len(chains) != len(d["chains"]): err("duplicate chain id")
for a in d["algorithms"]:
    if a.get("impact") not in ("shor", "grover", "pq"): err(f"algorithm {a['id']}: bad impact")
    if not a.get("sources"): err(f"algorithm {a['id']}: no sources")
for c in d["chains"]:
    for f in ["id", "name", "summary", "consensus", "inclusion", "last_checked"]:
        if not c.get(f): err(f"chain {c.get('id')}: missing {f}")
    if not is_date(c.get("last_checked")): err(f"chain {c['id']}: bad last_checked")
ids = set()
for i, r in enumerate(d["rows"]):
    tag = r.get("id", f"row#{i}")
    if tag in ids: err(f"{tag}: duplicate row id")
    ids.add(tag)
    if r.get("chain") not in chains: err(f"{tag}: unknown chain {r.get('chain')}")
    if r.get("stage") not in stages: err(f"{tag}: unknown stage {r.get('stage')}")
    if r.get("status") not in statuses: err(f"{tag}: unknown status {r.get('status')}")
    if r.get("vulnerability") not in vulns: err(f"{tag}: unknown vulnerability {r.get('vulnerability')}")
    for a in r.get("algorithms", []):
        if a not in algos: err(f"{tag}: unknown algorithm {a}")
    if not r.get("sources"): err(f"{tag}: no sources")
    for u in r.get("sources", []):
        if not is_url(u): err(f"{tag}: bad source url {u}")
    for p in r.get("proposals", []) + r.get("partial_mitigations", []):
        if p.get("url") is not None and not is_url(p["url"]): err(f"{tag}: bad proposal url {p.get('url')}")
    if not is_date(r.get("last_checked")): err(f"{tag}: bad last_checked")
    if r.get("vulnerability") == "shor" and r.get("status") == "Not required": err(f"{tag}: Shor-broken row cannot be 'Not required'")
    if r.get("status") == "Confirmed solution" and r.get("confirmed_solution", "None") == "None": err(f"{tag}: Confirmed solution needs confirmed_solution text")
    if r.get("status") == "Proposed" and not any(p.get("url") for p in r.get("proposals", [])): err(f"{tag}: Proposed needs at least one linked proposal")
    if r.get("status") == "No solution" and any(p.get("url") for p in r.get("proposals", [])): warn(f"{tag}: 'No solution' but has linked proposals")
for e in cl.get("entries", []):
    if not is_date(e.get("date")): err(f"changelog: bad date {e.get('date')}")
    if e.get("chain") != "all" and e.get("chain") not in chains: err(f"changelog: unknown chain {e.get('chain')}")
    if e.get("url") is not None and not is_url(e["url"]): err(f"changelog: bad url {e.get('url')}")

try:
    latest = json.load(open(f"{ROOT}/data/latest-update.json"))
except FileNotFoundError:
    latest = None
    err("missing data/latest-update.json")
except json.JSONDecodeError as e:
    latest = None
    err(f"latest-update.json: invalid JSON ({e})")
if latest is not None:
    if not is_date(latest.get("date")): err("latest-update: date must be YYYY-MM-DD")
    if not isinstance(latest.get("label"), str) or not latest.get("label").strip():
        err("latest-update: label required")
    if not isinstance(latest.get("markdown"), str) or not latest.get("markdown").strip():
        err("latest-update: markdown required")
    else:
        for m in re.finditer(r"\[([^\]]+)\]\(([^)]+)\)", latest["markdown"]):
            url = m.group(2)
            if not (isinstance(url, str) and re.match(r"^https://", url)):
                err(f"latest-update: link must be https: {url}")

if "--links" in sys.argv:
    urls = set(re.findall(r'https?://[^"\s]+', json.dumps(d) + json.dumps(cl) + json.dumps(latest or {})))
    for u in sorted(urls):
        try:
            req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 pqc-tracker-linkcheck"})
            code = urllib.request.urlopen(req, timeout=20).status
        except Exception as ex:
            code = getattr(ex, "code", str(ex))
        if code != 200: warn(f"link {code}: {u} (403/429 often means bot protection; verify manually)")

for w in warns: print("WARN ", w)
for e in errors: print("ERROR", e)
print(f"{len(d['chains'])} chains, {len(d['rows'])} rows, {len(d['algorithms'])} algorithms, {len(cl.get('entries', []))} changelog entries, latest-update {latest.get('date') if latest else 'missing'}")
print("OK" if not errors else f"{len(errors)} error(s)")
sys.exit(1 if errors else 0)
