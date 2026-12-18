#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

python -m pip install --upgrade pip poetry
poetry config virtualenvs.in-project true --local
poetry install --no-interaction --no-ansi

export PLAYWRIGHT_BROWSERS_PATH="$SCRIPT_DIR/.playwright-browsers"
poetry run playwright install chromium
