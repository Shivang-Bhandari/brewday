#!/usr/bin/env python3
"""
Line coverage for apps/web/src/data without a coverage package.

The catalog has no @vitest/coverage-v8, and wave 1 may not add packages, so this
reads what Node and Vitest already produce:

1. NODE_V8_COVERAGE makes every Vitest worker thread write V8 block coverage
   (byte ranges with execution counts) for every script it ran.
2. Vitest's file-system module cache (--fsModuleCachePath) holds the exact
   transformed code it executed for each module, and that code's source map.
3. Vitest wraps each module as  'use strict';async (<args>)=>{{<code>\\n}}  so a
   V8 offset minus the wrapper's length is an offset into the cached code. The
   script checks this for every module: the outermost V8 range must end exactly
   where the rebuilt script ends, or the module is reported as unmatched.

A source line counts as executable when the source map maps any generated code to
it and it holds code (not blank, not only a comment, not only brackets), and as
covered when any of that code ran (innermost V8 range wins). Results
from all workers are merged. This is close to Istanbul's line metric, not equal.

Usage (from the repo root):
  python3 apps/web/src/data/testing/v8_line_coverage.py [--min 85] [--show-missed]
  python3 apps/web/src/data/testing/v8_line_coverage.py --tests apps/web/src/data/export.test.ts
      (a negative control: one test file alone must show missed lines)

Standard library only.
"""

import argparse
import base64
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.getcwd()
SRC_PREFIX = "/src/data/"  # source-map `file` is relative to apps/web
WRAPPER_ARGS = [
    "__vite_ssr_exports__",
    "__vite_ssr_import_meta__",
    "__vite_ssr_import__",
    "__vite_ssr_dynamic_import__",
    "__vite_ssr_exportAll__",
    "__vite_ssr_exportName__",
]
CJS_ARGS = ["__filename", "__dirname", "module", "exports", "require"]
SOURCE_MAP_SEPARATOR = "\n//# vitestSourceMap="
B64 = {c: i for i, c in enumerate("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/")}


def decode_vlq(segment):
    values, shift, value = [], 0, 0
    for ch in segment:
        digit = B64[ch]
        value += (digit & 31) << shift
        if digit & 32:
            shift += 5
        else:
            values.append(-(value >> 1) if value & 1 else value >> 1)
            shift, value = 0, 0
    return values


def decode_mappings(mappings):
    """Yields (generated_line, generated_col, source_index, source_line)."""
    src, src_line, src_col = 0, 0, 0
    for gen_line, line in enumerate(mappings.split(";")):
        gen_col = 0
        for seg in line.split(","):
            if not seg:
                continue
            v = decode_vlq(seg)
            gen_col += v[0]
            if len(v) >= 4:
                src += v[1]
                src_line += v[2]
                src_col += v[3]
                yield gen_line, gen_col, src, src_line


def is_code_line(line):
    text = line.strip()
    if not text or text.startswith(("//", "/*", "*")):
        return False
    return any(ch not in "{}()[];,." for ch in text)


def is_test_or_helper(rel):
    name = os.path.basename(rel)
    return ".test." in name or "/testing/" in rel


def load_modules(cache_dir):
    """Maps source path (e.g. /src/data/db.ts) to (code, source_map) from Vitest's cache."""
    modules = {}
    for path in glob.glob(os.path.join(cache_dir, "*")):
        if not os.path.isfile(path) or os.path.basename(path) in ("CACHEDIR.TAG", "_metadata.json"):
            continue
        with open(path, encoding="utf-8") as fh:
            content = fh.read()
        idx = content.rfind(SOURCE_MAP_SEPARATOR)
        if idx == -1:
            continue
        code, raw_map = content[:idx], content[idx + len(SOURCE_MAP_SEPARATOR):]
        try:
            smap = json.loads(raw_map)
        except ValueError:
            continue
        file = smap.get("file") or ""
        if file.startswith(SRC_PREFIX) and not is_test_or_helper(file):
            modules.setdefault(file, []).append((code, smap, raw_map))
    return modules


def u16len(text):
    """Length in UTF-16 code units, the unit V8 offsets and source-map columns use."""
    return len(text.encode("utf-16-le")) // 2


def executed_script(code, raw_map, cjs, inline_map):
    """The script V8 ran: Vitest's wrapper around the code, optionally with an inline source map.
    Returns (wrapper length, script length) in UTF-16 units."""
    args = WRAPPER_ARGS + (CJS_ARGS if cjs else [])
    definition = "'use strict';async (" + ",".join(args) + ")=>{{"
    body = code
    if inline_map:
        inline = base64.b64encode(raw_map.encode("utf-8")).decode()
        body += "\n//# sourceMappingURL=data:application/json;base64," + inline + "\n"
    return u16len(definition), u16len(definition + body + "\n}}")


def counts_for(script_len, functions):
    counts = [0] * script_len
    ranges = [r for f in functions for r in f["ranges"]]
    ranges.sort(key=lambda r: (r["startOffset"], -r["endOffset"]))
    for r in ranges:  # outer first, inner last: the innermost range wins
        for i in range(r["startOffset"], min(r["endOffset"], script_len)):
            counts[i] = r["count"]
    return counts


def line_starts(text):
    """UTF-16 offset of the start of each line."""
    starts, pos = [0], 0
    for ch in text:
        pos += 2 if ord(ch) > 0xFFFF else 1
        if ch == "\n":
            starts.append(pos)
    return starts


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--min", type=float, default=None, help="fail if total line coverage is below this")
    ap.add_argument("--keep", default=None, help="keep the raw coverage and cache in this folder")
    ap.add_argument("--show-missed", action="store_true", help="list uncovered line numbers")
    ap.add_argument(
        "--tests", default="apps/web/src/data", help="test files or folder to run (default: all data tests)"
    )
    args = ap.parse_args()

    work = args.keep or tempfile.mkdtemp(prefix="brewday-cov-")
    cov_dir, cache_dir = os.path.join(work, "v8"), os.path.join(work, "cache")
    for d in (cov_dir, cache_dir):
        shutil.rmtree(d, ignore_errors=True)
    env = dict(os.environ, NODE_V8_COVERAGE=cov_dir)
    cmd = [
        "pnpm", "exec", "vitest", "run", args.tests, "--pool=threads",
        "--fsModuleCache", "--fsModuleCachePath=" + cache_dir,
    ]
    print("$ NODE_V8_COVERAGE=" + cov_dir + " " + " ".join(cmd), flush=True)
    run = subprocess.run(cmd, env=env, cwd=ROOT, capture_output=True, text=True)
    summary = [l for l in run.stdout.splitlines() if "Tests" in l or "Test Files" in l]
    print("\n".join(summary))
    if run.returncode != 0:
        print(run.stdout[-3000:], run.stderr[-3000:], sep="\n")
        sys.exit("vitest failed")

    modules = load_modules(cache_dir)
    executable, covered, unmatched = {}, {}, set()
    for cov_file in glob.glob(os.path.join(cov_dir, "*.json")):
        with open(cov_file, encoding="utf-8") as fh:
            data = json.load(fh)
        for script in data["result"]:
            url = script["url"]
            marker = "/apps/web" + SRC_PREFIX
            if marker not in url:
                continue
            rel = SRC_PREFIX + url.split(marker, 1)[1]
            if rel not in modules:
                continue
            outer_end = max(r["endOffset"] for f in script["functions"] for r in f["ranges"])
            match = None
            for code, smap, raw_map in modules[rel]:
                for cjs in (True, False):
                    for inline_map in (False, True):
                        definition_len, script_len = executed_script(code, raw_map, cjs, inline_map)
                        if script_len == outer_end:
                            match = (code, smap, definition_len, script_len)
                            break
                    if match:
                        break
                if match:
                    break
            if not match:
                unmatched.add(rel)
                continue
            code, smap, definition_len, script_len = match
            counts = counts_for(script_len, script["functions"])
            starts = line_starts(code)
            exe = executable.setdefault(rel, set())
            cov = covered.setdefault(rel, set())
            for gen_line, gen_col, src_idx, src_line in decode_mappings(smap["mappings"]):
                if src_idx != 0 or gen_line >= len(starts):
                    continue
                offset = definition_len + starts[gen_line] + gen_col
                exe.add(src_line + 1)
                if offset < len(counts) and counts[offset] > 0:
                    cov.add(src_line + 1)

    # Count only lines with code on them: no blank, comment-only or bracket-only lines.
    for rel in list(executable):
        with open(os.path.join(ROOT, "apps/web" + rel), encoding="utf-8") as fh:
            lines = fh.read().split("\n")
        keep = {n for n in executable[rel] if n <= len(lines) and is_code_line(lines[n - 1])}
        executable[rel] = keep
        covered[rel] = covered.get(rel, set()) & keep

    data_root = os.path.join(ROOT, "apps/web/src/data")
    never_loaded = []
    for dirpath, _, files in os.walk(data_root):
        for name in files:
            if name.endswith((".ts", ".tsx")):
                rel = SRC_PREFIX + os.path.relpath(os.path.join(dirpath, name), data_root)
                if not is_test_or_helper(rel) and rel not in executable:
                    never_loaded.append(rel)

    print("\nLine coverage of apps/web/src/data (tests and testing/ excluded)")
    print("%-40s %8s %8s %8s" % ("file", "covered", "lines", "percent"))
    total_cov = total_exe = 0
    for rel in sorted(executable):
        e, c = executable[rel], covered[rel] & executable[rel]
        total_cov += len(c)
        total_exe += len(e)
        pct = 100.0 * len(c) / len(e) if e else 100.0
        print("%-40s %8d %8d %7.1f%%" % (rel[len(SRC_PREFIX):], len(c), len(e), pct))
        if args.show_missed and e - c:
            print("    missed lines:", ", ".join(str(n) for n in sorted(e - c)))
    pct = 100.0 * total_cov / total_exe if total_exe else 0.0
    print("%-40s %8d %8d %7.1f%%" % ("TOTAL", total_cov, total_exe, pct))
    for rel in sorted(never_loaded):
        print("NEVER LOADED (not in the total; the run fails): " + rel)
    for rel in sorted(unmatched):
        print("UNMATCHED (cache and coverage disagree): " + rel)
    if not args.keep:
        shutil.rmtree(work, ignore_errors=True)
    if never_loaded or unmatched:
        sys.exit(1)
    if args.min is not None and pct < args.min:
        sys.exit("line coverage %.1f%% is below %.1f%%" % (pct, args.min))


if __name__ == "__main__":
    main()
