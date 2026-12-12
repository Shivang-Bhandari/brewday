#!/usr/bin/env python3
"""Evidence guardrails for the coffee app build harness.

No claim and no verdict is accepted unless it cites evidence that this script
recorded by running the check itself. Agents never type evidence; they cite it.

Commands (run from the repo root):
  python3 scripts/evidence.py run --run N --task T07 --role worker -- <shell command>
  python3 scripts/evidence.py show E003-T07-w002
  python3 scripts/evidence.py verify-report --run N --task T07
  python3 scripts/evidence.py verify-verdict --run N --file .build/runs/003/verdicts/T07-a1.json
  python3 scripts/evidence.py check-chain --run N

Hook entry points (called by Claude Code, input JSON on stdin):
  python3 scripts/evidence.py hook-protect   PreToolUse, all sessions
  python3 scripts/evidence.py hook-map       PreToolUse Write|Edit, inside worker and auditor subagents
  python3 scripts/evidence.py hook-stop      Stop (SubagentStop), inside worker and auditor subagents
  python3 scripts/evidence.py hook-auditor-write   PreToolUse Write|Edit, inside the auditor only

What this can and cannot guarantee:
  It guarantees every cited evidence id exists, was produced by actually running
  a command through this script, belongs to the right task and role, was run on
  the same code that is being judged, and that every number a claim states
  appears in that command's real output. It cannot guarantee that the command
  is the right check for the claim; the auditor judges that, and the user's
  spot checks judge the auditor.
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import shlex
import subprocess
import sys

BUILD = ".build"
RUNS = os.path.join(BUILD, "runs")
AGENTS = os.path.join(BUILD, "agents")
ROLES = {"worker": "w", "auditor": "a", "orchestrator": "o"}
TAIL_CHARS = 4000
MAX_STOP_BLOCKS = 3
ID_RE = re.compile(r"\bE(\d{3})-(T\d+)-([wao])(\d{3})\b")
CLAIM_LINE_RE = re.compile(r"^\s*-\s+(C\d+[a-z]?)\b(.*)$")
AC_RE = re.compile(r"^\s*-\s+(AC\d+)\s*:", re.M)


# ---------- helpers ----------

def die(msg, code=1):
    print("ERROR: " + msg, file=sys.stderr)
    sys.exit(code)


def run_dir(run):
    return os.path.join(RUNS, f"{int(run):03d}")


def ev_dir(run):
    return os.path.join(run_dir(run), "evidence")


def ev_log(run):
    return os.path.join(ev_dir(run), "log.jsonl")


def sha(data):
    if isinstance(data, str):
        data = data.encode("utf-8", "replace")
    return hashlib.sha256(data).hexdigest()


def git(*args):
    r = subprocess.run(["git", *args], capture_output=True)
    if r.returncode != 0:
        die("git " + " ".join(args) + " failed: " + r.stderr.decode(errors="replace").strip())
    return r.stdout


def tree_fingerprint():
    """Hash of the code being judged: HEAD, tracked changes and untracked files, excluding .build/."""
    h = hashlib.sha256()
    h.update(git("rev-parse", "HEAD"))
    h.update(git("diff", "HEAD", "--binary", "--", ".", ":(exclude).build"))
    untracked = git("ls-files", "--others", "--exclude-standard", "-z", "--", ".", ":(exclude).build")
    for path in sorted(p for p in untracked.decode().split("\0") if p):
        h.update(path.encode())
        try:
            with open(path, "rb") as f:
                h.update(hashlib.sha256(f.read()).digest())
        except OSError:
            h.update(b"<unreadable>")
    return h.hexdigest()


def load_log(run):
    path = ev_log(run)
    rows = []
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for n, line in enumerate(f, 1):
                if line.strip():
                    try:
                        rows.append(json.loads(line))
                    except json.JSONDecodeError:
                        die(f"{path} line {n} is not valid JSON (the log was edited by hand)")
    return rows


def chain_problems(rows):
    problems = []
    prev = "0" * 64
    for i, r in enumerate(rows):
        body = {k: v for k, v in r.items() if k != "entry_hash"}
        if r.get("prev_hash") != prev:
            problems.append(f"entry {i + 1} ({r.get('id')}): previous-hash link is broken")
        if sha(json.dumps(body, sort_keys=True)) != r.get("entry_hash"):
            problems.append(f"entry {i + 1} ({r.get('id')}): entry was changed after it was recorded")
        out_path = os.path.join(os.path.dirname(ev_log(r["run"])), r["id"] + ".out")
        try:
            with open(out_path, "rb") as f:
                if hashlib.sha256(f.read()).hexdigest() != r.get("output_sha256"):
                    problems.append(f"{r.get('id')}: saved output file was changed")
        except OSError:
            problems.append(f"{r.get('id')}: saved output file is missing")
        prev = r.get("entry_hash")
    return problems


def index(rows):
    return {r["id"]: r for r in rows}


def numbers_in(text):
    """Numbers stated in a claim, ignoring ids such as C1, AC3, T07, E003-T07-w001 and versions like v2."""
    text = ID_RE.sub(" ", text)
    text = re.sub(r"\b(?:AC|C|T|L|v|V)\d+[a-z]?\b", " ", text)
    return set(re.findall(r"(?<![\w.])\d+(?:\.\d+)?(?![\w])", text))


def output_text(ev):
    out_path = os.path.join(ev_dir(ev["run"]), ev["id"] + ".out")
    try:
        with open(out_path, encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return ""


def unsupported_numbers(text, evs):
    haystack = " ".join(f"exit {e['exit_code']}\n" + e["command"] + "\n" + output_text(e) for e in evs)
    tokens = set(re.findall(r"\d+(?:\.\d+)?", haystack))
    return sorted(n for n in numbers_in(text) if n not in tokens)


def final_tree_path(run, task):
    return os.path.join(run_dir(run), "tasks", f"{task}.final_tree")


# ---------- run ----------

def cmd_run(args):
    if args.role not in ROLES:
        die(f"--role must be one of {sorted(ROLES)}")
    if not re.fullmatch(r"T\d+", args.task):
        die("--task must look like T07")
    parts = list(args.command)
    if parts and parts[0] == "--":
        parts = parts[1:]
    # One argument: a full shell command string (use this for pipes and quotes).
    # Several arguments: re-quote them exactly as the shell passed them.
    command = parts[0] if len(parts) == 1 else shlex.join(parts)
    command = command.strip()
    if not command:
        die("give the command after --")
    os.makedirs(ev_dir(args.run), exist_ok=True)
    rows = load_log(args.run)
    problems = chain_problems(rows)
    if problems:
        die("evidence log is damaged, stop and tell the orchestrator:\n  - " + "\n  - ".join(problems))
    letter = ROLES[args.role]
    seq = 1 + sum(1 for r in rows if r["task"] == args.task and r["role"] == args.role)
    ev_id = f"E{int(args.run):03d}-{args.task}-{letter}{seq:03d}"
    tree_before = tree_fingerprint()
    started = datetime.datetime.now(datetime.timezone.utc)
    proc = subprocess.run(["bash", "-c", command], capture_output=True, timeout=args.timeout)
    output = proc.stdout + (b"\n--- stderr ---\n" + proc.stderr if proc.stderr else b"")
    tree_after = tree_fingerprint()
    out_path = os.path.join(ev_dir(args.run), ev_id + ".out")
    with open(out_path, "wb") as f:
        f.write(output)
    text = output.decode("utf-8", "replace")
    entry = {
        "id": ev_id, "run": int(args.run), "task": args.task, "role": args.role,
        "command": command, "exit_code": proc.returncode,
        "started_at": started.isoformat(timespec="seconds"),
        "tree_fingerprint": tree_after,
        "tree_changed_during_run": tree_before != tree_after,
        "output_sha256": hashlib.sha256(output).hexdigest(),
        "output_tail": text[-TAIL_CHARS:],
        "prev_hash": rows[-1]["entry_hash"] if rows else "0" * 64,
    }
    entry["entry_hash"] = sha(json.dumps(entry, sort_keys=True))
    with open(ev_log(args.run), "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")
    print(f"evidence {ev_id}  exit {proc.returncode}")
    if entry["tree_changed_during_run"]:
        print("note: the command changed files; this evidence describes the code after it ran")
    print("----- output (last lines) -----")
    print("\n".join(text.splitlines()[-40:]))


def cmd_show(args):
    m = ID_RE.fullmatch(args.id)
    if not m:
        die("not an evidence id")
    ev = index(load_log(int(m.group(1)))).get(args.id)
    if not ev:
        die(f"{args.id} not found")
    print(json.dumps({k: v for k, v in ev.items() if k != "output_tail"}, indent=2))
    print("----- output -----")
    print(output_text(ev))


# ---------- worker report ----------

def parse_report(path):
    text = open(path, encoding="utf-8").read()
    status = re.search(r"^status:\s*(\w+)", text, re.M)
    section = re.search(r"^## Claims\s*\n(.*?)(?=^## |\Z)", text, re.M | re.S)
    claims = []
    if section:
        for line in section.group(1).splitlines():
            m = CLAIM_LINE_RE.match(line)
            if m:
                claims.append((m.group(1), m.group(2).strip()))
    return (status.group(1) if status else None), claims, text


def report_problems(run, task):
    rep = os.path.join(run_dir(run), "worker-reports", f"{task}.md")
    card = os.path.join(run_dir(run), "tasks", f"{task}.md")
    if not os.path.exists(rep):
        return [f"no report at {rep}"]
    rows = load_log(run)
    problems = chain_problems(rows)
    evs = index(rows)
    status, claims, _ = parse_report(rep)
    if status not in {"done", "partial", "blocked"}:
        problems.append("first lines must include 'status: done', 'status: partial' or 'status: blocked'")
    if status != "blocked" and not claims:
        problems.append("the Claims section has no claim lines ('- C1 [...] [E...] text')")
    current = tree_fingerprint()
    seen = set()
    for cid, rest in claims:
        if cid in seen:
            problems.append(f"{cid}: claim id is used twice")
        seen.add(cid)
        ids = [m.group(0) for m in ID_RE.finditer(rest)]
        if not ids:
            problems.append(f"{cid}: cites no evidence id. Run the check with scripts/evidence.py run and cite the id, or move this to 'Not done or unsure'")
            continue
        cited = []
        for i in ids:
            ev = evs.get(i)
            if not ev:
                problems.append(f"{cid}: evidence {i} does not exist")
            elif ev["task"] != task or ev["role"] != "worker" or ev["run"] != int(run):
                problems.append(f"{cid}: evidence {i} belongs to {ev['role']} of run {ev['run']} {ev['task']}, not to this worker")
            elif ev["tree_fingerprint"] != current:
                problems.append(f"{cid}: evidence {i} was recorded before your last change to the code. Run the check again and cite the new id")
            else:
                cited.append(ev)
        if cited:
            missing = unsupported_numbers(rest, cited)
            if missing:
                problems.append(f"{cid}: states {', '.join(missing)} but no cited evidence output contains that number. Copy numbers from the output")
    if status in {"done", "partial"} and os.path.exists(card):
        acs = set(AC_RE.findall(open(card, encoding="utf-8").read()))
        claimed = set(re.findall(r"\bAC\d+\b", " ".join(r for _, r in claims)))
        for ac in sorted(acs - claimed, key=lambda s: int(s[2:])):
            problems.append(f"{ac}: the card's criterion has no claim. Add one, even if it failed")
    return problems


def cmd_verify_report(args):
    problems = report_problems(args.run, args.task)
    if problems:
        print("Worker report rejected:\n  - " + "\n  - ".join(problems), file=sys.stderr)
        sys.exit(2)
    fp = tree_fingerprint()
    with open(final_tree_path(args.run, args.task), "w") as f:
        f.write(fp + "\n")
    print(f"report for {args.task} accepted; code fingerprint saved for the auditor")


# ---------- auditor verdict ----------

def verdict_problems(path, run=None):
    try:
        v = json.load(open(path, encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        return [f"cannot read verdict {path}: {e}"]
    run = int(run if run is not None else v.get("run", 0))
    task = v.get("task_id")
    rows = load_log(run)
    problems = chain_problems(rows)
    evs = index(rows)
    ft = final_tree_path(run, task or "?")
    expected_tree = open(ft).read().strip() if os.path.exists(ft) else None
    if expected_tree is None:
        problems.append(f"no accepted worker report for {task} (missing {ft}); audit only after verify-report passes")

    def check(label, ids, text, need):
        if not isinstance(ids, list) or not ids:
            if need:
                problems.append(f"{label}: no evidence_ids. Run the check with scripts/evidence.py run --role auditor and cite it")
            return
        cited = []
        for i in ids:
            ev = evs.get(i)
            if not ev:
                problems.append(f"{label}: evidence {i} does not exist")
            elif ev["role"] != "auditor" or ev["task"] != task or ev["run"] != run:
                problems.append(f"{label}: evidence {i} is not the auditor's own evidence for {task}; the worker's evidence cannot prove a verdict")
            elif expected_tree and ev["tree_fingerprint"] != expected_tree:
                problems.append(f"{label}: evidence {i} was run on different code than the worker handed over")
            else:
                cited.append(ev)
        if cited and text:
            missing = unsupported_numbers(text, cited)
            if missing:
                problems.append(f"{label}: evidence text states {', '.join(missing)} but no cited output contains it")

    for c in v.get("claims", []) if isinstance(v.get("claims"), list) else []:
        cid = c.get("id", "?")
        check(f"claim {cid}", c.get("evidence_ids"), c.get("evidence", ""), need=True)
    for m in v.get("missed_criteria", []) if isinstance(v.get("missed_criteria"), list) else []:
        check(f"missed {m.get('criterion', '?')}", m.get("evidence_ids"), m.get("evidence", ""), need=True)
    return problems


def cmd_verify_verdict(args):
    problems = verdict_problems(args.file, args.run)
    if problems:
        print("Verdict rejected:\n  - " + "\n  - ".join(problems), file=sys.stderr)
        sys.exit(2)
    print("verdict evidence accepted")


def cmd_check_chain(args):
    problems = chain_problems(load_log(args.run))
    if problems:
        print("Evidence log damaged:\n  - " + "\n  - ".join(problems), file=sys.stderr)
        sys.exit(2)
    print(f"evidence log for run {args.run} is intact")


# ---------- hooks ----------

def hook_input():
    try:
        return json.load(sys.stdin)
    except json.JSONDecodeError:
        return {}


def deny(reason):
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse",
                                             "permissionDecision": "deny",
                                             "permissionDecisionReason": reason}}))
    sys.exit(0)


PROTECTED = re.compile(r"(^|/)\.build/(ledger\.jsonl|runs/\d{3}/evidence/|runs/\d{3}/tasks/T\d+\.final_tree|agents/)")


def cmd_hook_protect(_args):
    data = hook_input()
    tool = data.get("tool_name", "")
    ti = data.get("tool_input", {}) or {}
    if tool in {"Write", "Edit", "MultiEdit", "NotebookEdit"}:
        path = ti.get("file_path") or ti.get("path") or ti.get("notebook_path") or ""
        if PROTECTED.search(path.replace("\\", "/")):
            deny("Evidence, the ledger and code fingerprints are written only by scripts/evidence.py and scripts/ledger.py.")
    if tool == "Bash":
        cmd = ti.get("command", "")
        if re.search(r"\.build/(ledger\.jsonl|runs/\d{3}/evidence|agents/|runs/\d{3}/tasks/T\d+\.final_tree)", cmd) or "final_tree" in cmd:
            allowed = re.fullmatch(r"\s*(python3\s+(\"?\$CLAUDE_PROJECT_DIR\"?/)?scripts/(evidence|ledger)\.py\b[^;&|<>`$]*|(cat|head|tail|ls|wc|grep)\s[^;&|<>`]*)\s*", cmd)
            if not allowed:
                deny("Only scripts/evidence.py and scripts/ledger.py may touch evidence and the ledger; reading with cat, head, tail, ls, wc or grep is fine.")
    sys.exit(0)


def cmd_hook_auditor_write(_args):
    data = hook_input()
    if data.get("tool_name") in {"Write", "Edit", "MultiEdit", "NotebookEdit"}:
        path = ((data.get("tool_input") or {}).get("file_path") or "").replace("\\", "/")
        if not re.search(r"\.build/runs/\d{3}/(verdicts|scratch)/", path):
            deny("The auditor may write only its verdict file and scratch files under the run folder. Describe problems in the verdict; do not fix them.")
    sys.exit(0)


def cmd_hook_map(_args):
    data = hook_input()
    agent = data.get("agent_id") or data.get("session_id")
    path = ((data.get("tool_input") or {}).get("file_path") or "").replace("\\", "/")
    m = re.search(r"\.build/runs/(\d{3})/(worker-reports|verdicts)/(T\d+)(?:-a(\d+))?\.(md|json)$", path)
    if agent and m:
        os.makedirs(AGENTS, exist_ok=True)
        rec = {"run": int(m.group(1)), "kind": "report" if m.group(2) == "worker-reports" else "verdict",
               "task": m.group(3), "path": path[path.index(".build/"):], "blocks": 0}
        p = os.path.join(AGENTS, re.sub(r"[^\w.-]", "_", agent) + ".json")
        if os.path.exists(p):
            try:
                rec["blocks"] = json.load(open(p)).get("blocks", 0)
            except (OSError, json.JSONDecodeError):
                pass
        json.dump(rec, open(p, "w"))
    sys.exit(0)


def cmd_hook_stop(args):
    data = hook_input()
    agent = data.get("agent_id") or data.get("session_id") or "unknown"
    p = os.path.join(AGENTS, re.sub(r"[^\w.-]", "_", agent) + ".json")
    if not os.path.exists(p):
        os.makedirs(AGENTS, exist_ok=True)
        counter = p + ".nowrite"
        n = int(open(counter).read()) + 1 if os.path.exists(counter) else 1
        if n > MAX_STOP_BLOCKS:
            os.remove(counter)
            sys.exit(0)  # nothing written: no final_tree, so the orchestrator cannot accept the task
        open(counter, "w").write(str(n))
        what = "report" if args.role == "worker" else "verdict file"
        print(json.dumps({"decision": "block", "reason": f"You have not written your {what} with the Write tool yet. Write it to the path in your prompt, citing evidence ids, then stop."}))
        sys.exit(0)
    rec = json.load(open(p))
    if rec["kind"] == "report":
        problems = report_problems(rec["run"], rec["task"])
    else:
        problems = verdict_problems(rec["path"], rec["run"])
    if not problems:
        if rec["kind"] == "report":
            with open(final_tree_path(rec["run"], rec["task"]), "w") as f:
                f.write(tree_fingerprint() + "\n")
        os.remove(p)
        sys.exit(0)
    rec["blocks"] = rec.get("blocks", 0) + 1
    json.dump(rec, open(p, "w"))
    if rec["blocks"] > MAX_STOP_BLOCKS:
        # Let the agent stop, but leave a marker so the orchestrator rejects the work.
        with open(os.path.join(run_dir(rec["run"]), f"{rec['task']}.guard_failed"), "w") as f:
            f.write("\n".join(problems) + "\n")
        sys.exit(0)
    print(json.dumps({"decision": "block",
                      "reason": "Your output cites claims without valid evidence. Fix each item and stop again:\n- " + "\n- ".join(problems)}))
    sys.exit(0)


# ---------- main ----------

def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--run", type=int, required=True)
    r.add_argument("--task", required=True)
    r.add_argument("--role", required=True)
    r.add_argument("--timeout", type=int, default=900)
    r.add_argument("command", nargs=argparse.REMAINDER)
    r.set_defaults(fn=cmd_run)
    s = sub.add_parser("show"); s.add_argument("id"); s.set_defaults(fn=cmd_show)
    vr = sub.add_parser("verify-report"); vr.add_argument("--run", type=int, required=True)
    vr.add_argument("--task", required=True); vr.set_defaults(fn=cmd_verify_report)
    vv = sub.add_parser("verify-verdict"); vv.add_argument("--run", type=int)
    vv.add_argument("--file", required=True); vv.set_defaults(fn=cmd_verify_verdict)
    cc = sub.add_parser("check-chain"); cc.add_argument("--run", type=int, required=True)
    cc.set_defaults(fn=cmd_check_chain)
    sub.add_parser("hook-protect").set_defaults(fn=cmd_hook_protect)
    sub.add_parser("hook-map").set_defaults(fn=cmd_hook_map)
    sub.add_parser("hook-auditor-write").set_defaults(fn=cmd_hook_auditor_write)
    hs = sub.add_parser("hook-stop"); hs.add_argument("--role", choices=["worker", "auditor"], required=True)
    hs.set_defaults(fn=cmd_hook_stop)
    args = p.parse_args()
    if args.cmd.startswith("hook-") and os.environ.get("CLAUDE_PROJECT_DIR"):
        os.chdir(os.environ["CLAUDE_PROJECT_DIR"])
    if not os.path.isdir(BUILD):
        die("run this from the repo root (no .build folder here)")
    args.fn(args)


if __name__ == "__main__":
    main()
