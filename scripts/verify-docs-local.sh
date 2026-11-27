#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EPIK_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${EPIK_ROOT}"

echo "============================================================="
echo " EPIK SITE & PLAYGROUND BUILDER"
echo "============================================================="

pnpm build:site

echo "============================================================="
echo " Site build complete!"
echo " - Docs       : site/index.html"
echo " - Playground : site/playground/index.html"
echo "============================================================="

if [[ "${1:-}" == "--serve" ]]; then
  PORT="${PORT:-8000}"
  echo "Serving locally at http://localhost:${PORT}/ (Press Ctrl+C to stop)..."
  echo " - Docs       : http://localhost:${PORT}/"
  echo " - Playground : http://localhost:${PORT}/playground/"
  python3 -m http.server "${PORT}" --directory site
fi
