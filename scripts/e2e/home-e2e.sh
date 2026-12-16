#!/usr/bin/env bash
# 사는곳 비교: 장소 검색 → 시간표(지하철 그래프 + 점마다 카카오 도보 1번) → 요청 검증 → 대중교통 추정(요청 시에만 카카오 대중교통 1번) → 일일 사용량.
# 노트는 없다(#385) — 핀·목적지는 요청 본문으로 보내고 서버는 저장하지 않는다.
source "$(dirname "$0")/lib.sh"
stub_reset

# 같은 서버에서 여러 번 돌려도 쓴 횟수가 겹치지 않게 일일 사용량을 지운다
sql "TRUNCATE home_api_usage" >/dev/null

SUPER="$(auth "$(login super)")"

# ---- 카카오 스텁 — 앞부분은 application-e2e.yml 의 dapi-url 경로다 ----

stub_json GET /kakao/v2/local/search/keyword.json \
  '{"documents": [{"place_name": "판교테크노밸리", "address_name": "경기 성남시 분당구 삼평동 681", "road_address_name": "경기 성남시 분당구 판교역로 146", "category_name": "기관,단체 > 기업", "phone": "031-000-0000", "x": "127.1095", "y": "37.4012"}]}'

stub_json GET /kakao/v2/routing/walk '{"status": "OK", "route": {"properties": {"totalDistance": 150, "totalTime": 200}}}'

# ---- 인증·장소 검색 ----

expect_super_only GET "/api/home/places?query=aa"
step "노트 API 는 없다" 404 GET /api/home/notes "" "$SUPER"

QUERY="$(printf '%s' '판교테크노밸리' | jq -sRr @uri)"
step "장소 검색" 200 GET "/api/home/places?query=${QUERY}" "" "$SUPER"
expect '.data | length' '1'
expect '.data[0].place_name' '판교테크노밸리'
expect '.data[0].address_name' '경기 성남시 분당구 삼평동 681'
expect '.data[0].road_address_name' '경기 성남시 분당구 판교역로 146'
expect '.data[0].lat' '37.4012'
expect '.data[0].lng' '127.1095'
step "검색어가 2자 미만" 400 GET "/api/home/places?query=%EA%B0%95" "" "$SUPER"
expect '.detail' '검색어는 2자 이상 입력해주세요'

# ---- 시간표 — 점마다 가장 가까운 역까지 카카오 도보 1번 + 지하철 그래프 ----
# 노선도는 운영에서 손으로 넣는 기준 데이터라 SQL 로 넣는다: A선(배차 240초) 역1—역2—역3, B선(배차 600초) 역3—역4, 역3 환승 60초
sql "INSERT INTO subway_lines (id, code, name, headway_seconds) VALUES (9001, 'E2E_A', 'A선', 240), (9002, 'E2E_B', 'B선', 600) ON CONFLICT DO NOTHING;
INSERT INTO subway_stations (id, name, lat, lng, bjd_code, road_address) VALUES
  (9001, '역1', 37.500, 127.000, '', ''), (9002, '역2', 37.500, 127.010, '', ''),
  (9003, '역3', 37.500, 127.020, '', ''), (9004, '역4', 37.510, 127.020, '', '') ON CONFLICT DO NOTHING;
INSERT INTO subway_station_nodes (id, station_id, line_id, station_code) VALUES
  (9001, 9001, 9001, 'E1'), (9002, 9002, 9001, 'E2'), (9003, 9003, 9001, 'E3'), (9004, 9003, 9002, 'E3'), (9005, 9004, 9002, 'E4') ON CONFLICT DO NOTHING;
INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds) VALUES
  (9001, 9001, 9002, 'ride', 120), (9002, 9002, 9001, 'ride', 120), (9003, 9002, 9003, 'ride', 120), (9004, 9003, 9002, 'ride', 120),
  (9005, 9004, 9005, 'ride', 180), (9006, 9005, 9004, 'ride', 180), (9007, 9003, 9004, 'transfer', 60), (9008, 9004, 9003, 'transfer', 60)
  ON CONFLICT DO NOTHING" >/dev/null

stub_json GET /kakao/v2/routing/walk '{"status": "OK", "route": {"properties": {"totalDistance": 150, "totalTime": 200}}}'

# 핀은 역1 남쪽 약 111m, 목적지는 역4 북쪽 약 111m
BODY='{"pins": [{"name": "집", "lat": 37.499, "lng": 127.000}], "destinations": [{"name": "회사", "lat": 37.511, "lng": 127.020}]}'
expect_super_only POST /api/home/timetable "$BODY"
step "시간표" 200 POST /api/home/timetable "$BODY" "$SUPER"
# 200 + 120 + 900(역1→역4: 대기 120 + 240 + 환승 60 + 대기 300 + 180) + 120 + 200 = 1540초 → 26분
expect '.data.pins[0].candidates[0].station.name' '역1'
expect '.data.pins[0].candidates[0].method' 'WALK'
expect '.data.pins[0].candidates | length' '2'
expect '.data.destinations[0].candidates[0].station.name' '역4'
expect '.data.cells[0][0].start.station.name' '역1'
expect '.data.cells[0][0].minutes' '26'
expect '.data.cells[0][0].subway_minutes' '15'
expect '.data.cells[0][0].transfers' '1'
expect '.data.cells[0][0].estimated' 'false'
[ "$(stub_count GET /kakao/v2/routing/walk)" = "2" ] || fail "도보는 핀 1 + 목적지 1 = 2 번 불러야 한다"

step "핀이 없으면 400" 400 POST /api/home/timetable '{"pins": [], "destinations": [{"name": "회사", "lat": 37.511, "lng": 127.020}]}' "$SUPER"
step "한국 밖 좌표면 400" 400 POST /api/home/timetable '{"pins": [{"name": "집", "lat": 40.0, "lng": 127.000}], "destinations": [{"name": "회사", "lat": 37.511, "lng": 127.020}]}' "$SUPER"

# ---- 대중교통 추정 — 지하철로 이어지지 않는 칸을 요청 시에만 카카오 대중교통(버스 포함) 1건으로 잰다 ----
# 본문은 칸 하나(pin → destination)다 — 시간표 본문(pins·destinations)과 모양이 다르다. expect_super_only 도 이 본문을 써야 한다:
# 인증은 메서드 보안이라 본문을 먼저 읽어, 틀린 본문이면 401 대신 400 이 온다. 1,380초 → 23분, steps 중 걷기 아닌 구간(BUS 1개)이 탑승 구간 수다
CELL_BODY='{"pin": {"name": "집", "lat": 37.499, "lng": 127.000}, "destination": {"name": "회사", "lat": 37.511, "lng": 127.020}}'
stub_json GET /kakao/v2/routing/publictraffic \
  '{"status": "OK", "routes": [{"properties": {"type": "BUS", "totalTime": 1380, "totalDistance": 8100, "fare": {"currency": "KRW", "value": 1500}}, "steps": [{"properties": {"type": "WALKING", "duration": 300, "distance": 400}}, {"properties": {"type": "BUS", "duration": 780, "distance": 7300, "vehicles": [{"id": "1001", "name": "관악01", "type": "마을버스"}]}}, {"properties": {"type": "WALKING", "duration": 300, "distance": 400}}]}]}'

expect_super_only POST /api/home/timetable/estimate "$CELL_BODY"
step "대중교통 추정" 200 POST /api/home/timetable/estimate "$CELL_BODY" "$SUPER"
expect '.data.minutes' '23'
expect '.data.transit_sections' '1'
expect '.data.method' 'transit'
[ "$(stub_count GET /kakao/v2/routing/publictraffic)" = "1" ] || fail "대중교통 추정은 누른 칸 수(1)만큼만 불러야 한다"

# ---- 일일 사용량 — 장소 검색은 세지 않고 도보 2건 + 대중교통 1건을 센다 ----

USAGE="$(sql "SELECT string_agg(api_kind || ':' || call_count, ',' ORDER BY api_kind) FROM home_api_usage WHERE usage_date = (now() AT TIME ZONE 'Asia/Seoul')::date")"
[ "$USAGE" = "TRANSIT:1,WALK:2" ] || fail "일일 사용량이 다르다: '$USAGE'"

ok "home"
