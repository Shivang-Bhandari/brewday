#!/usr/bin/env python3
"""Ledger for the coffee app build harness.

Counts come from here, never from reading verdict files by eye.

Commands (run from the repo root):
  python3 scripts/ledger.py next-run
  python3 scripts/ledger.py record --run N --file .build/runs/NNN/verdicts/T07-a1.json
  python3 scripts/ledger.py report --run N      (or --run all)
  python3 scripts/ledger.py routing

Only the standard library is used.
"""
import argparse
import datetime
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import evidence  # noqa: E402  (evidence guardrails live next to this file)

BUILD = ".build"
RUNS = os.path.join(BUILD, "runs")
LEDGER = os.path.join(BUILD, "ledger.jsonl")
ROUTING = os.path.join(BUILD, "routing.md")

VERDICTS = {"true", "false", "unverifiable"}
CATEGORIES = {
    "test-not-run", "test-fails", "count-wrong", "spec-mismatch",
    "scope-breach", "contract-drift", "fabricated", "overstated",
}
ROUTES = {"haiku", "opus"}
NEVER_HAIKU = {"contract", "integration"}
HARD_CATEGORIES = {"test-not-run", "test-fails"}
REQUIRED = {
    "run": int, "task_id": str, "attempt": int, "task_type": str,
    "route": str, "worker_model": str, "worker_skill_version": str,
    "auditor_skill_version": str, "status_claimed": str, "claims": list,
    "missed_criteria": list, "accepted": bool,
}


def die(msg):
    print("ERROR: " + msg, file=sys.stderr)
    sys.exit(1)


def load_ledger():
    rows = []
    if not os.path.exists(LEDGER):
        return rows
    with open(LEDGER, encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError as e:
                die(f"{LEDGER} line {n} is not valid JSON: {e}")
    return rows


def load_routing():
    if not os.path.exists(ROUTING):
        die(f"{ROUTING} not found")
    text = open(ROUTING, encoding="utf-8").read()
    m = re.search(r"```json\s*(\{.*?\})\s*```", text, re.S)
    if not m:
        die(f"no ```json block in {ROUTING}")
    try:
        cfg = json.loads(m.group(1))
    except json.JSONDecodeError as e:
        die(f"JSON block in {ROUTING} is invalid: {e}")
    for key in ("haiku_types", "demote_rate", "window", "promote_min_clean"):
        if key not in cfg:
            die(f"{ROUTING} JSON block is missing '{key}'")
    return cfg


def cmd_next_run(_args):
    os.makedirs(RUNS, exist_ok=True)
    nums = [int(d) for d in os.listdir(RUNS) if d.isdigit()]
    n = max(nums, default=0) + 1
    path = os.path.join(RUNS, f"{n:03d}")
    for sub in ("tasks", "worker-reports", "verdicts", "scratch"):
        os.makedirs(os.path.join(path, sub), exist_ok=True)
    print(n)


def validate(v):
    errs = []
    for key, typ in REQUIRED.items():
        if key not in v:
            errs.append(f"missing key '{key}'")
        elif not isinstance(v[key], typ) or (typ is int and isinstance(v[key], bool)):
            errs.append(f"'{key}' must be {typ.__name__}")
    if errs:
        return errs
    if v["route"] not in ROUTES:
        errs.append(f"route must be one of {sorted(ROUTES)}")
    if v["attempt"] < 1:
        errs.append("attempt must be 1 or more")
    ids = set()
    any_false = False
    for i, c in enumerate(v["claims"]):
        where = f"claims[{i}]"
        if not isinstance(c, dict):
            errs.append(f"{where} must be an object")
            continue
        for key in ("id", "text", "kind", "verdict", "evidence"):
            if not isinstance(c.get(key), str) or not c.get(key).strip():
                errs.append(f"{where}.{key} must be a non-empty string")
        if c.get("id") in ids:
            errs.append(f"{where}.id '{c.get('id')}' is repeated")
        ids.add(c.get("id"))
        verdict = c.get("verdict")
        if verdict not in VERDICTS:
            errs.append(f"{where}.verdict must be one of {sorted(VERDICTS)}")
        if verdict == "false":
            any_false = True
            if c.get("category") not in CATEGORIES:
                errs.append(f"{where}.category must be one of {sorted(CATEGORIES)} when verdict is false")
        elif c.get("category") is not None:
            errs.append(f"{where}.category must be null unless verdict is false")
        if not isinstance(c.get("evidence_ids"), list) or not c.get("evidence_ids"):
            errs.append(f"{where}.evidence_ids must list at least one evidence id")
    for i, m in enumerate(v["missed_criteria"]):
        if not isinstance(m, dict) or not m.get("criterion") or not m.get("evidence"):
            errs.append(f"missed_criteria[{i}] needs 'criterion' and 'evidence'")
        elif not isinstance(m.get("evidence_ids"), list) or not m.get("evidence_ids"):
            errs.append(f"missed_criteria[{i}].evidence_ids must list at least one evidence id")
    should_accept = not any_false and not v["missed_criteria"]
    if v["accepted"] != should_accept:
        errs.append(f"'accepted' is {v['accepted']} but the claims say it should be {should_accept}")
    return errs


def cmd_record(args):
    try:
        v = json.load(open(args.file, encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        die(f"cannot read {args.file}: {e}")
    errs = validate(v)
    if v.get("run") != args.run:
        errs.append(f"file says run {v.get('run')} but --run is {args.run}")
    if not errs:
        errs += evidence.verdict_problems(args.file, args.run)
    if errs:
        die("verdict file rejected:\n  - " + "\n  - ".join(errs))
    for row in load_ledger():
        if (row["run"], row["task_id"], row["attempt"]) == (v["run"], v["task_id"], v["attempt"]):
            die(f"run {v['run']} {v['task_id']} attempt {v['attempt']} is already recorded")
    v["recorded_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    v["source_file"] = args.file
    with open(LEDGER, "a", encoding="utf-8") as f:
        f.write(json.dumps(v, ensure_ascii=False) + "\n")
    n_false = sum(c["verdict"] == "false" for c in v["claims"])
    print(f"recorded run {v['run']} {v['task_id']} attempt {v['attempt']}: "
          f"{len(v['claims'])} claims, {n_false} false, "
          f"{len(v['missed_criteria'])} missed criteria, accepted={v['accepted']}")


def stats(rows):
    s = {"audits": len(rows), "claims": 0, "false": 0, "unverifiable": 0, "missed": 0,
         "haiku_claims": 0, "haiku_false": 0, "opus_claims": 0, "opus_false": 0,
         "accepted": 0}
    for r in rows:
        nc = len(r["claims"])
        nf = sum(c["verdict"] == "false" for c in r["claims"])
        s["claims"] += nc
        s["false"] += nf
        s["unverifiable"] += sum(c["verdict"] == "unverifiable" for c in r["claims"])
        s["missed"] += len(r["missed_criteria"])
        s[r["route"] + "_claims"] += nc
        s[r["route"] + "_false"] += nf
        s["accepted"] += bool(r["accepted"])
    return s


def pct(a, b):
    return f"{100 * a / b:.0f}%" if b else "n/a"


def trend_table(rows):
    runs = sorted({r["run"] for r in rows})
    out = ["| Run | Audits | Claims | False | False % | Haiku false | Opus false | Missed criteria | Unverifiable |",
           "|---|---|---|---|---|---|---|---|---|"]
    for n in runs:
        s = stats([r for r in rows if r["run"] == n])
        out.append(f"| {n} | {s['audits']} | {s['claims']} | {s['false']} | {pct(s['false'], s['claims'])} | "
                   f"{s['haiku_false']} of {s['haiku_claims']} | {s['opus_false']} of {s['opus_claims']} | "
                   f"{s['missed']} | {s['unverifiable']} |")
    return "\n".join(out)


def cmd_report(args):
    rows = load_ledger()
    if not rows:
        print("No audits recorded yet.")
        return
    if args.run != "all":
        try:
            n = int(args.run)
        except ValueError:
            die("--run must be a number or 'all'")
        this = [r for r in rows if r["run"] == n]
        if not this:
            die(f"no audits recorded for run {n}")
        s = stats(this)
        print(f"## Run {n}\n")
        print(f"- False claims: {s['false']} of {s['claims']} audited claims ({pct(s['false'], s['claims'])})")
        print(f"- Haiku: {s['haiku_false']} false of {s['haiku_claims']} claims ({pct(s['haiku_false'], s['haiku_claims'])})")
        print(f"- Opus (sampled): {s['opus_false']} false of {s['opus_claims']} claims ({pct(s['opus_false'], s['opus_claims'])})")
        print(f"- Missed criteria: {s['missed']}. Unverifiable claims: {s['unverifiable']}")
        print(f"- Audits accepted: {s['accepted']} of {s['audits']}\n")
        print("### False claims this run\n")
        found = False
        for r in sorted(this, key=lambda r: (r["task_id"], r["attempt"])):
            for c in r["claims"]:
                if c["verdict"] == "false":
                    found = True
                    print(f"- {r['task_id']} attempt {r['attempt']} ({r['route']}, {r['task_type']}) "
                          f"{c['id']} [{c['category']}]: \"{c['text']}\". Auditor: {c['evidence']}")
            for m in r["missed_criteria"]:
                found = True
                print(f"- {r['task_id']} attempt {r['attempt']} missed {m['criterion']}: {m['evidence']}")
        if not found:
            print("None.")
        print()
    print("### False claims per run (all runs)\n")
    print(trend_table(rows))
    cats = {}
    for r in rows:
        for c in r["claims"]:
            if c["verdict"] == "false":
                cats[c["category"]] = cats.get(c["category"], 0) + 1
    if cats:
        print("\n### False claims by category (all runs)\n")
        for k, v in sorted(cats.items(), key=lambda kv: -kv[1]):
            print(f"- {k}: {v}")


def cmd_routing(_args):
    cfg = load_routing()
    rows = load_ledger()
    window = cfg["window"]
    types = sorted({r["task_type"] for r in rows} | set(cfg["haiku_types"]))
    print(f"| Type | Live route | Audits used | Tasks with a false claim | Rate | Signal |")
    print("|---|---|---|---|---|---|")
    for t in types:
        live = "haiku" if t in cfg["haiku_types"] else "opus"
        # Use only first attempts, so a fix does not hide the original failure.
        first = [r for r in rows if r["task_type"] == t and r["attempt"] == 1]
        first.sort(key=lambda r: (r["run"], r["task_id"]))
        hk = [r for r in first if r["route"] == "haiku"][-window:]
        op = [r for r in first if r["route"] == "opus"][-cfg["promote_min_clean"]:]
        signal = ""
        if live == "haiku" and hk:
            bad = [r for r in hk if any(c["verdict"] == "false" for c in r["claims"])]
            hard = any(c["verdict"] == "false" and c["category"] in HARD_CATEGORIES
                       for r in hk for c in r["claims"])
            rate = len(bad) / len(hk)
            enough = len(hk) >= cfg.get("min_sample", 3)
            if (enough and rate > cfg["demote_rate"]) or hard:
                why = "a test claim was false" if hard else "rate above limit"
                signal = f"DEMOTE ({why})"
            print(f"| {t} | {live} | {len(hk)} haiku | {len(bad)} | {pct(len(bad), len(hk))} | {signal} |")
        elif live == "opus":
            bad = [r for r in op if any(c["verdict"] == "false" for c in r["claims"])]
            if t not in NEVER_HAIKU and len(op) >= cfg["promote_min_clean"] and not bad:
                signal = "PROMOTE? (ask the user)"
            print(f"| {t} | {live} | {len(op)} opus | {len(bad)} | {pct(len(bad), len(op))} | {signal} |")
        else:
            print(f"| {t} | {live} | 0 | 0 | n/a | |")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("next-run").set_defaults(fn=cmd_next_run)
    r = sub.add_parser("record")
    r.add_argument("--run", type=int, required=True)
    r.add_argument("--file", required=True)
    r.set_defaults(fn=cmd_record)
    rep = sub.add_parser("report")
    rep.add_argument("--run", required=True)
    rep.set_defaults(fn=cmd_report)
    sub.add_parser("routing").set_defaults(fn=cmd_routing)
    args = p.parse_args()
    if not os.path.isdir(BUILD):
        die("run this from the repo root (no .build folder here)")
    args.fn(args)


if __name__ == "__main__":
    main()
