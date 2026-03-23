#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────
# Connect the Dots — End-to-end Integration Tests
# Usage: ./test/e2e.sh [BASE_URL]
# Default BASE_URL: http://localhost
# ─────────────────────────────────────────────────────────────────

set -euo pipefail

BASE="${1:-http://localhost}"
PASS=0
FAIL=0
ERRORS=()

GREEN='\033[0;32m'
RED='\033[0;31m'
CYAN='\033[0;36m'
DIM='\033[2m'
NC='\033[0m'

ok()   { echo -e "${GREEN}  ✓${NC} $1"; ((PASS++)); }
fail() { echo -e "${RED}  ✗${NC} $1"; ((FAIL++)); ERRORS+=("$1"); }
info() { echo -e "${CYAN}▸${NC} $1"; }

echo ""
echo -e "${CYAN}══════════════════════════════════════════${NC}"
echo -e "${CYAN}  Connect the Dots — Integration Tests    ${NC}"
echo -e "${CYAN}  Target: ${BASE}${NC}"
echo -e "${CYAN}══════════════════════════════════════════${NC}"
echo ""

# ── 1. Health check ───────────────────────────────────────────────
info "Health check"
HEALTH=$(curl -sf "$BASE/api/health" || echo "FAIL")
if echo "$HEALTH" | grep -q '"ok"'; then
  ok "GET /api/health → { status: ok }"
else
  fail "GET /api/health failed (got: $HEALTH)"
fi

# ── 2. POST metadata ──────────────────────────────────────────────
info "Metadata — POST"
META_RESP=$(curl -sf -X POST "$BASE/api/metadata" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test Doc","description":"An integration test artifact","filePath":"/storage/uploads/test.txt"}' \
  || echo "FAIL")

if echo "$META_RESP" | grep -q '"title"'; then
  ok "POST /api/metadata → record created"
else
  fail "POST /api/metadata failed (got: $META_RESP)"
fi

# ── 3. GET metadata ───────────────────────────────────────────────
info "Metadata — GET"
META_LIST=$(curl -sf "$BASE/api/metadata" || echo "FAIL")
if echo "$META_LIST" | grep -q '"title"'; then
  ok "GET /api/metadata → list returned"
  if echo "$META_LIST" | grep -q '"Test Doc"'; then
    ok "GET /api/metadata → contains posted record"
  else
    fail "GET /api/metadata → posted record not found in response"
  fi
else
  fail "GET /api/metadata failed (got: $META_LIST)"
fi

# ── 4. File upload ────────────────────────────────────────────────
info "File upload"
TMPFILE=$(mktemp /tmp/ctd-test-XXXXXX.txt)
echo "Connect the Dots integration test payload — $(date)" > "$TMPFILE"

UPLOAD_RESP=$(curl -sf -X POST "$BASE/api/upload-file" \
  -F "file=@$TMPFILE" \
  || echo "FAIL")

if echo "$UPLOAD_RESP" | grep -q '"objectName"'; then
  ok "POST /api/upload-file → file stored in MinIO"
  OBJECT_NAME=$(echo "$UPLOAD_RESP" | grep -o '"objectName":"[^"]*"' | cut -d'"' -f4)
  ok "  objectName: $OBJECT_NAME"
else
  fail "POST /api/upload-file failed (got: $UPLOAD_RESP)"
  OBJECT_NAME=""
fi

rm -f "$TMPFILE"

# ── 5. File retrieve ──────────────────────────────────────────────
info "File retrieve"
if [ -n "${OBJECT_NAME:-}" ]; then
  GET_STATUS=$(curl -sf -o /dev/null -w "%{http_code}" \
    "$BASE/api/get-file?name=$(python3 -c "import urllib.parse; print(urllib.parse.quote('$OBJECT_NAME'))" 2>/dev/null || echo "$OBJECT_NAME")" \
    || echo "000")
  if [ "$GET_STATUS" = "200" ]; then
    ok "GET /api/get-file?name=<object> → 200 OK"
  else
    fail "GET /api/get-file → HTTP $GET_STATUS"
  fi
else
  fail "GET /api/get-file → skipped (upload failed)"
fi

# ── 6. Unknown route returns 404 ──────────────────────────────────
info "404 handling"
STATUS_404=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/nonexistent-route")
if [ "$STATUS_404" = "404" ]; then
  ok "GET /api/nonexistent-route → 404"
else
  fail "GET /api/nonexistent-route → expected 404, got $STATUS_404"
fi

# ── Summary ───────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}══════════════════════════════════════════${NC}"
TOTAL=$((PASS + FAIL))
echo -e "  Results: ${GREEN}${PASS} passed${NC} / ${RED}${FAIL} failed${NC} / ${TOTAL} total"
if [ ${#ERRORS[@]} -gt 0 ]; then
  echo ""
  echo -e "${RED}  Failed tests:${NC}"
  for e in "${ERRORS[@]}"; do
    echo -e "    ${DIM}• $e${NC}"
  done
fi
echo -e "${CYAN}══════════════════════════════════════════${NC}"
echo ""

[ "$FAIL" -eq 0 ] && exit 0 || exit 1
