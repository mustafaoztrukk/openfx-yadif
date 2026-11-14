#!/bin/bash
# Runs the scripts against the mock Resolve. Needs luajit, python3 with numpy,
# Pillow, tifffile and scikit-image, and ffmpeg.
# usage: tests/run_all.sh [WORK_DIR]
set -e
here="$(cd "$(dirname "$0")" && pwd)"
work="${1:-$(mktemp -d)}"
python3 "$here/make_cases.py" "$work/cases"
python3 "$here/make_format_samples.py" "$work/formats"
luajit "$here/run_scenarios.lua" "$work/cases" "$work/formats"
luajit "$here/run_cases.lua" "$work/cases" | tee "$work/run.log"
if grep -q "HATA\|hedefe tam oturmadi" "$work/run.log"; then
  echo "FAILED: a case ended with an error or off target"
  exit 1
fi
python3 "$here/contact_sheet.py" "$work/cases" "$work/sheet"
echo "all passed; before/after sheets: $work/sheet_*.png"
