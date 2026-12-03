#!/usr/bin/env bash
set -euo pipefail
node /opt/format-core/src/verifier.cjs "/app/output/answer.lake" "/tests/spec.json" "/logs/verifier"
