#!/usr/bin/env python3
"""
Line coverage for apps/web/src/features/onboarding, without a coverage package.

Runs the data layer's V8 line-coverage script (apps/web/src/data/testing/v8_line_coverage.py,
standard library only) with its folder pointed at this feature instead of src/data. The
script itself is not copied or changed; only its two folder constants are swapped in memory.
Tests and testing/ are excluded, as there.

Usage (from the repo root):
  python3 apps/web/src/features/onboarding/testing/line_coverage.py --tests apps/web/src/features/onboarding [--min 80] [--show-missed]
"""
import sys

SCRIPT = "apps/web/src/data/testing/v8_line_coverage.py"

with open(SCRIPT, encoding="utf-8") as fh:
    source = fh.read()

for old, new in (
    ('SRC_PREFIX = "/src/data/"', 'SRC_PREFIX = "/src/features/onboarding/"'),
    ('"apps/web/src/data")', '"apps/web/src/features/onboarding")'),
    ("Line coverage of apps/web/src/data ", "Line coverage of apps/web/src/features/onboarding "),
):
    if old not in source:
        sys.exit("coverage script changed; cannot point it at onboarding: " + old)
    source = source.replace(old, new)

exec(compile(source, SCRIPT, "exec"), {"__name__": "__main__", "__file__": SCRIPT})
