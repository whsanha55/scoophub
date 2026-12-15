#!/usr/bin/env bash
# 사는곳 비교: 노트 → 목적지·후보지 등록 → 지금 측정(스텁 대중교통 경로) → 통계(임시값·출근 슬롯 표본·자차 예측)
#            → 변경(PATCH null 로 선택 입력 지우기·좌표를 바꾼 구간의 표본 삭제와 재측정) → 삭제 → 일일 사용량 → 시간표(지하철 그래프).
# 등록·변경 뒤의 구간 갱신은 요청이 돌아간 뒤 비동기로 돌기 때문에 스텁 호출 수를 기다린다(wait_count).
source "$(dirname "$0")/lib.sh"
stub_reset

# wait_count <METHOD> <urlPath> <기대 수> — 비동기 갱신이 스텁을 <기대 수>번 부를 때까지 최대 10초 기다린다
wait_count() {
  local waited=0
  until [ "$(stub_count "$1" "$2")" -ge "$3" ]; do
    [ "$waited" -lt 50 ] || fail "$1 $2 호출이 $3 번이 되어야 하는데 $(stub_count "$1" "$2") 번이다"
    sleep 0.2
    waited=$((waited + 1))
  done
}
# 같은 서버에서 여러 번 돌려도 쓴 횟수가 겹치지 않게 지난 실행의 노트(목적지·후보지·표본은 연쇄 삭제)와 일일 사용량을 지운다
sql "TRUNCATE home_note, home_api_usage RESTART IDENTITY CASCADE" >/dev/null

ID="$(unique)"
SUPER="$(auth "$(login super)")"

# ---- 카카오 스텁 — 앞부분은 application-e2e.yml 의 dapi-url / navi-url 경로다 ----

stub_json GET /kakao/v2/local/search/keyword.json \
  '{"documents": [{"place_name": "판교테크노밸리", "address_name": "경기 성남시 분당구 삼평동 681", "road_address_name": "경기 성남시 분당구 판교역로 146", "category_name": "기관,단체 > 기업", "phone": "031-000-0000", "x": "127.1095", "y": "37.4012"}]}'

# 가장 빠른 경로 1개: 22분 · 1,250원 · 환승 1회 · 12.3km
stub_json GET /kakao/v2/routing/publictraffic \
  '{"routes": [{"properties": {"totalTime": 1320, "totalDistance": 12300, "fare": {"value": 1250}, "transfers": 1, "type": "BUS"}, "steps": [{"properties": {"vehicles": [{"name": "7호선"}]}}, {"properties": {"vehicles": [{"name": "관악01"}]}}]}]}'

# 자차 예측: 24분 · 15.4km · 통행료 없음 — 기본 연비(12.0km/L)·유류비(1,750원/L)로 15.400 ÷ 12.0 × 1750 = 2,246원
stub_json GET /kakao-navi/v1/future/directions \
  '{"routes": [{"summary": {"distance": 15400, "duration": 1440, "fare": {"toll": 0}}}]}'

# ---- 인증·장소 검색 ----

expect_super_only GET /api/home/notes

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

# ---- 노트 ----

step "노트 생성(기본값)" 200 POST /api/home/notes "{\"title\": \"E2E 이사 $ID\"}" "$SUPER"
NOTE_ID="$(json '.data.id')"
expect '.data.title' "E2E 이사 $ID"
expect '.data.settings.fuel_efficiency' '12.0'
expect '.data.settings.fuel_price' '1750'
expect '.data.destination_count' '0'
expect '.data.candidate_count' '0'
expect '.data | has("last_opened_at")' 'true'
expect '.data.last_opened_at' 'null'

step "노트 목록" 200 GET /api/home/notes "" "$SUPER"
expect "[.data[] | select(.id == $NOTE_ID)] | length" '1'

step "제목이 비었다" 400 POST /api/home/notes '{"title": " "}' "$SUPER"
expect '.detail' '제목은 1~100자로 입력해주세요'
step "없는 노트" 404 GET /api/home/notes/999999999 "" "$SUPER"
expect '.detail' '노트를 찾을 수 없습니다'

# ---- 목적지·후보지 ----

DEST_BODY='{"name": "회사", "place_name": "판교테크노밸리", "address": "경기 성남시 분당구 판교역로 166", "lat": 37.3948, "lng": 127.1116, "arrive_time": "08:30"}'
step "목적지 추가(대중교통)" 200 POST "/api/home/notes/$NOTE_ID/destinations" "$DEST_BODY" "$SUPER"
DEST_ID="$(json '.data.id')"
expect '.data.note_id' "$NOTE_ID"
expect '.data.mode' 'TRANSIT'
expect '.data.visits_per_week' '5'
expect '.data.arrive_time' '08:30'
expect '.data.enabled' 'true'

step "한국 밖 좌표" 400 POST "/api/home/notes/$NOTE_ID/destinations" \
  '{"name": "도쿄", "address": "x", "lat": 35.6, "lng": 139.7, "arrive_time": "08:30"}' "$SUPER"
step "없는 노트에 목적지" 404 POST /api/home/notes/999999999/destinations "$DEST_BODY" "$SUPER"

CAND_BODY='{"name": "판교 백현동 아파트", "place_name": "백현동 힐스테이트", "address": "경기 성남시 분당구 백현동", "lat": 37.4012, "lng": 127.1082}'
step "후보지 추가" 200 POST "/api/home/notes/$NOTE_ID/candidates" "$CAND_BODY" "$SUPER"
CAND_ID="$(json '.data.id')"
expect '.data.note_id' "$NOTE_ID"
expect '.data.place_name' '백현동 힐스테이트'
expect '.data.memo' ''
# 후보지를 등록하면 노트의 대중교통 목적지와 이루는 구간이 요청 뒤에 비동기로 지금 측정된다
wait_count GET /kakao/v2/routing/publictraffic 1

step "후보지 좌표 없음" 400 POST "/api/home/notes/$NOTE_ID/candidates" '{"name": "x"}' "$SUPER"

# ---- 지금 측정(대중교통) → 임시값 ----

step "지금 측정" 200 POST "/api/home/notes/$NOTE_ID/measure-now" "" "$SUPER"
expect '.data.requested' '1'
expect '.data.succeeded' '1'
expect '.data.failed | length' '0'
[ "$(stub_count GET /kakao/v2/routing/publictraffic)" = "2" ] || fail "대중교통 경로는 등록 뒤 갱신 1회 + 지금 측정 1회 = 2 번 불러야 한다"

step "통계 — 출근 표본이 없어 임시값만 있다" 200 GET "/api/home/notes/$NOTE_ID/stats" "" "$SUPER"
expect '.data | length' '1'
expect '.data[0].candidate_id' "$CAND_ID"
expect '.data[0].destination_id' "$DEST_ID"
expect '.data[0].mode' 'TRANSIT'
expect '.data[0].minutes' 'null'
expect '.data[0].error_minutes' 'null'
expect '.data[0].sample_count' '0'
expect '.data[0].confidence' 'null'
expect '.data[0].arrival_over' 'false'
expect '.data[0].temp_minutes' '22'
expect '.data[0].temp_fare_won' '1250'
expect '.data[0].temp_summary' '7호선 → 관악01, 환승 1회'
expect '.data[0].temp_landing_url | startswith("https://map.kakao.com/link/by/traffic/")' 'true'
expect '.data[0].prediction' 'null'

# ---- 출근 슬롯 표본 — 잡이 슬롯마다 하루 한 행씩 남기는 형태를 미리 넣는다 ----

sql "INSERT INTO home_leg_sample (candidate_id, destination_id, mode, slot, measured_date, minutes, fare_won, summary, measured_at)
     SELECT $CAND_ID, $DEST_ID, 'TRANSIT', '0730', (now() AT TIME ZONE 'Asia/Seoul')::date - d, m, 1250, '버스 1회(도보 4분)', now()
     FROM (VALUES (0, 22), (1, 23), (2, 24)) AS v(d, m)" >/dev/null

step "통계 — 출근 슬롯 표본 3일의 중앙값" 200 GET "/api/home/notes/$NOTE_ID/stats" "" "$SUPER"
expect '.data[0].minutes' '23.0'
expect '.data[0].error_minutes' '2'
expect '.data[0].sample_count' '3'
expect '.data[0].confidence' 'MEASURING'
expect '.data[0].min_minutes' '22'
expect '.data[0].max_minutes' '24'
expect '.data[0].fare_won' '1250'
expect '.data[0].summary' '버스 1회(도보 4분)'
expect '.data[0].temp_minutes' '22'

# ---- 자차 목적지 — 등록만으로 예측을 받는다 ----

step "자차 목적지 추가" 200 POST "/api/home/notes/$NOTE_ID/destinations" \
  '{"name": "강남역", "address": "서울 강남구", "lat": 37.498, "lng": 127.028, "arrive_time": "08:30", "mode": "CAR"}' "$SUPER"
CAR_DEST_ID="$(json '.data.id')"
expect '.data.mode' 'CAR'
expect '.data | has("parking_won")' 'true'
expect '.data.parking_won' 'null'
# 자차 예측(평일 5일 × 2 번)도 요청 뒤에 비동기로 받는다
wait_count GET /kakao-navi/v1/future/directions 10

step "통계 — 자차 구간은 예측 한 건" 200 GET "/api/home/notes/$NOTE_ID/stats" "" "$SUPER"
expect '.data | length' '2'
expect '.data[1].candidate_id' "$CAND_ID"
expect '.data[1].destination_id' "$CAR_DEST_ID"
expect '.data[1].mode' 'CAR'
expect '.data[1].minutes' 'null'
expect '.data[1].sample_count' '0'
expect '.data[1].temp_minutes' 'null'
expect '.data[1].prediction.minutes' '24'
expect '.data[1].prediction.fare_won' '2246'
expect '.data[1].prediction.distance_m' '15400'
expect '.data[1].prediction.summary' '15.4km, 유료도로 없음 · 5일 예측 중앙값'

# ---- 노트 상세 ----

step "노트 상세" 200 GET "/api/home/notes/$NOTE_ID" "" "$SUPER"
expect '.data.note.id' "$NOTE_ID"
expect '.data.note.title' "E2E 이사 $ID"
expect '.data.note.destination_count' '2'
expect '.data.note.candidate_count' '1'
expect '.data.note.last_opened_at != null' 'true'
expect '.data.destinations | length' '2'
expect '.data.candidates | length' '1'
expect '.data.stats | length' '2'
expect '.data.destinations[1].arrive_time' '08:30'

# ---- 변경 ----

step "노트 변경 — 보낸 설정 키만 바뀐다" 200 PATCH "/api/home/notes/$NOTE_ID" \
  '{"settings": {"fuel_efficiency": 10.0}}' "$SUPER"
expect '.data.title' "E2E 이사 $ID"
expect '.data.settings.fuel_efficiency' '10.0'
expect '.data.settings.fuel_price' '1750'
expect '.data.destination_count' '2'

step "노트 변경 — settings 의 키를 null 로 보내면 기본값으로 되돌린다" 200 PATCH "/api/home/notes/$NOTE_ID" \
  '{"settings": {"fuel_price": 2000}}' "$SUPER"
expect '.data.settings.fuel_price' '2000'
step "노트 변경 — null 로 보낸 settings 키는 지운다" 200 PATCH "/api/home/notes/$NOTE_ID" \
  '{"settings": {"fuel_price": null}}' "$SUPER"
expect '.data.settings.fuel_price' '1750'
expect '.data.settings.fuel_efficiency' '10.0'

step "후보지 변경" 200 PATCH "/api/home/notes/$NOTE_ID/candidates/$CAND_ID" '{"memo": "남향"}' "$SUPER"
expect '.data.name' '판교 백현동 아파트'
expect '.data.memo' '남향'
step "후보지 변경 — 보내지 않은 필드는 그대로" 200 PATCH "/api/home/notes/$NOTE_ID/candidates/$CAND_ID" '{"sort_order": 1}' "$SUPER"
expect '.data.memo' '남향'
expect '.data.place_name' '백현동 힐스테이트'

step "목적지 좌표 변경 — 보내지 않은 필드는 그대로" 200 PATCH "/api/home/notes/$NOTE_ID/destinations/$DEST_ID" '{"lat": 37.395, "max_minutes": 60}' "$SUPER"
expect '.data.lat' '37.395'
expect '.data.name' '회사'
expect '.data.visits_per_week' '5'
expect '.data.max_minutes' '60'
step "목적지 변경 — null 을 보내면 최대 허용 시간을 지운다" 200 PATCH "/api/home/notes/$NOTE_ID/destinations/$DEST_ID" '{"max_minutes": null}' "$SUPER"
expect '.data.max_minutes' 'null'
expect '.data.lat' '37.395'

# 좌표가 바뀐 구간은 표본이 지워지고 요청 뒤에 비동기로 지금 측정을 다시 한다 (대중교통 3 번째 호출)
wait_count GET /kakao/v2/routing/publictraffic 3
step "통계 — 좌표를 바꾼 구간은 슬롯 표본이 지워지고 임시값만 다시 생긴다" 200 GET "/api/home/notes/$NOTE_ID/stats" "" "$SUPER"
expect '.data[0].sample_count' '0'
expect '.data[0].minutes' 'null'
expect '.data[0].temp_minutes' '22'
expect '.data[1].prediction.minutes' '24'

# ---- 삭제 ----

step "후보지 삭제" 200 DELETE "/api/home/notes/$NOTE_ID/candidates/$CAND_ID" "" "$SUPER"
expect '.data.deleted' "$CAND_ID"
step "이미 삭제한 후보지" 404 DELETE "/api/home/notes/$NOTE_ID/candidates/$CAND_ID" "" "$SUPER"
step "목적지 삭제" 200 DELETE "/api/home/notes/$NOTE_ID/destinations/$DEST_ID" "" "$SUPER"
expect '.data.deleted' "$DEST_ID"
step "노트 상세 — 남은 것만" 200 GET "/api/home/notes/$NOTE_ID" "" "$SUPER"
expect '.data.destinations | length' '1'
expect '.data.candidates | length' '0'
expect '.data.stats | length' '0'
step "노트 삭제" 200 DELETE "/api/home/notes/$NOTE_ID" "" "$SUPER"
expect '.data.deleted' "$NOTE_ID"
step "삭제한 노트" 404 GET "/api/home/notes/$NOTE_ID" "" "$SUPER"

# ---- 일일 사용량 — 장소 검색은 세지 않고 대중교통·자차만 종류별로 센다 ----

USAGE="$(sql "SELECT string_agg(api_kind || ':' || call_count, ',' ORDER BY api_kind) FROM home_api_usage WHERE usage_date = (now() AT TIME ZONE 'Asia/Seoul')::date")"
# TRANSIT 3 = 후보지 등록 뒤 갱신 1 + 지금 측정 1 + 좌표 변경 뒤 갱신 1
[ "$USAGE" = "CAR:10,TRANSIT:3" ] || fail "일일 사용량이 다르다: '$USAGE'"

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

step "시간표용 노트" 200 POST /api/home/notes "{\"title\": \"E2E 시간표 $ID\"}" "$SUPER"
TT_NOTE="$(json '.data.id')"
# 핀은 역1 남쪽 약 111m, 목적지는 역4 북쪽 약 111m
step "시간표 목적지" 200 POST "/api/home/notes/$TT_NOTE/destinations" \
  '{"name": "회사", "lat": 37.511, "lng": 127.020, "arrive_time": "08:30"}' "$SUPER"
step "시간표 핀" 200 POST "/api/home/notes/$TT_NOTE/candidates" '{"name": "집", "lat": 37.499, "lng": 127.000}' "$SUPER"

expect_super_only POST "/api/home/notes/$TT_NOTE/timetable"
step "시간표" 200 POST "/api/home/notes/$TT_NOTE/timetable" "" "$SUPER"
# 200 + 120 + 900(역1→역4: 대기 120 + 240 + 환승 60 + 대기 300 + 180) + 120 + 200 = 1540초 → 26분
expect '.data.pins[0].access.station.name' '역1'
expect '.data.pins[0].access.method' 'WALK'
expect '.data.pins[0].alternatives | length' '3'
expect '.data.destinations[0].access.station.name' '역4'
expect '.data.cells[0].minutes' '26'
expect '.data.cells[0].subway_minutes' '15'
expect '.data.cells[0].transfers' '1'
expect '.data.cells[0].estimated' 'false'
[ "$(stub_count GET /kakao/v2/routing/walk)" = "2" ] || fail "도보는 핀 1 + 목적지 1 = 2 번 불러야 한다"
step "없는 노트의 시간표" 404 POST /api/home/notes/999999999/timetable "" "$SUPER"

ok "home"
