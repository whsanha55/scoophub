#!/usr/bin/env bash
# 배포 후 스모크 — 운영 인스턴스(127.0.0.1:20010 / 20020)의 대표 경로를 두드려 본다.
#   scripts/deploy/smoke.sh backend|frontend|all   (기본 all)
# 성공: "smoke ok (N checks)" 출력 → exit 0. 실패: 실패 체크를 전부 출력 → exit 1 (deploy.sh 가 롤백을 판단한다).
# 의존성: curl, python3(표준 라이브러리만). 슈퍼 JWT 는 backend/.env 의 JWT_SECRET 으로 5분짜리 HS256 을 만든다(값은 출력하지 않음).
# 꼭 살아 있어야 하는 경로만 넣는다 — 깨지면 배포가 되돌려지므로 "있으면 좋은" 검사는 넣지 않는다.
set -uo pipefail
cd "$(dirname "$0")/../.."

TARGET="${1:-all}"
JWT_ENV_FILE="${JWT_ENV_FILE:-$PWD/backend/.env}" # 운영 .env 는 배포 클론에만 있다 — 다른 클론에서 시험할 때 override
BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:20010}"
UI_URL="${UI_URL:-http://127.0.0.1:20020}"
BODY="$(mktemp)"; trap 'rm -f "$BODY"' EXIT
OK=0; FAILS=()

check() { # check <label> <expected_http> <url> [curl 옵션...]
  local label="$1" want="$2" url="$3"; shift 3
  local code; code="$(curl -sL -o "$BODY" -w '%{http_code}' -A scoophub-smoke "$@" "$url")"  # -L: / 는 /stock 등으로 307
  if [ "$code" = "$want" ]; then OK=$((OK+1)); else FAILS+=("$label: HTTP $code (기대 $want) $url"); fi
}
expect_body() { # expect_body <regex> <label>  — 직전 check 의 본문
  if grep -qE "$1" "$BODY"; then OK=$((OK+1)); else FAILS+=("$2: 본문에 '$1' 없음"); fi
}

if [[ "$TARGET" == all || "$TARGET" == backend ]]; then
  check "actuator health" 200 "$BACKEND_URL/actuator/health"; expect_body '"status":"UP"' "actuator health"
  TOKEN="$(python3 - "$JWT_ENV_FILE" <<'EOF'
import base64, hmac, hashlib, json, re, sys, time
secret = next((m.group(1).strip().strip('"').strip("'") for line in open(sys.argv[1])
               if (m := re.match(r'^JWT_SECRET=(.*)$', line.strip()))), '')
if not secret:
    sys.exit(1)
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()
h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(',', ':')).encode())
p = b64(json.dumps({"sub": "deploy-smoke", "is_super": True, "iat": int(time.time()), "exp": int(time.time()) + 300},
                   separators=(',', ':')).encode())
print(f"{h}.{p}." + b64(hmac.new(secret.encode(), f"{h}.{p}".encode(), hashlib.sha256).digest()))
EOF
)" || { echo "smoke FAIL: JWT_SECRET 읽기/서명 실패 ($JWT_ENV_FILE)"; exit 1; }
  AUTH=(-H "Authorization: Bearer $TOKEN")
  check "GET /api/schedules" 200 "$BACKEND_URL/api/schedules" "${AUTH[@]}"; expect_body '"job_id":"crawl_health"' "schedules"
  check "GET /api/notify/routes" 200 "$BACKEND_URL/api/notify/routes" "${AUTH[@]}"; expect_body '"category":"system"' "notify routes"
  check "GET /api/weather" 200 "$BACKEND_URL/api/weather" "${AUTH[@]}"
  check "GET /api/stock/watchlist" 200 "$BACKEND_URL/api/stock/watchlist" "${AUTH[@]}"
  check "GET /api/hotdeal/feed" 200 "$BACKEND_URL/api/hotdeal/feed?limit=1" "${AUTH[@]}"
fi

if [[ "$TARGET" == all || "$TARGET" == frontend ]]; then
  for p in / /stock /stock/backtest /quant /calculators /tax/simulation; do
    check "UI $p" 200 "$UI_URL$p"
  done
  check "UI /sitemap.xml" 200 "$UI_URL/sitemap.xml"; expect_body '<loc>' "sitemap"
fi

if (( ${#FAILS[@]} )); then
  printf 'smoke FAIL (%d/%d checks):\n' "${#FAILS[@]}" "$(( ${#FAILS[@]} + OK ))"
  printf '  - %s\n' "${FAILS[@]}"
  exit 1
fi
echo "smoke ok ($OK checks)"
