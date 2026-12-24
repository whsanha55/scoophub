#!/usr/bin/env bash
# Toneforge: 상황 추가(v1 포함)·수정 → 카드(자동화 대신 toneforge_writer 로 넣음) 답하기·다시 저장 → 새 버전 뒤 옛 카드 숨김 → 버전 숫자.
source "$(dirname "$0")/lib.sh"

NAME="상황$(unique)"
SUPER="$(auth "$(login super)")"

# add_version <상황 id> <버전 번호>
add_version() {
  sql "SET ROLE toneforge_writer; INSERT INTO toneforge_version (situation_id, version_no, body, change_note) VALUES ($1, $2, '본문', '이유')" >/dev/null
}

# add_round <상황 id> <버전 번호> — 카드 한 장과 후보 5개
add_round() {
  sql "SET ROLE toneforge_writer;
    WITH r AS (
      INSERT INTO toneforge_round (version_id, prompt)
      SELECT id, '글감' FROM toneforge_version WHERE situation_id = $1 AND version_no = $2
      RETURNING id
    )
    INSERT INTO toneforge_candidate (round_id, position, text) SELECT r.id, n, '후보 ' || n FROM r, generate_series(1, 5) n" >/dev/null
}

# ---- 상황 ----
step "상황 추가" 200 POST /api/toneforge/situations "{\"name\": \"$NAME\", \"description\": \"설명\"}" "$SUPER"
SID="$(json '.data.id')"
expect '.data.version_no' '1'
expect '.data.remaining_count' '0'
step "같은 이름" 409 POST /api/toneforge/situations "{\"name\": \"$NAME\"}" "$SUPER"
step "빈 이름" 400 POST /api/toneforge/situations '{"name": "  "}' "$SUPER"
step "설명만 수정" 200 PATCH "/api/toneforge/situations/$SID" '{"description": "새 설명"}' "$SUPER"
expect '.data.name' "$NAME"
expect '.data.description' '새 설명'

# ---- 답하기 ----
add_round "$SID" 1
add_round "$SID" 1
step "카드 목록" 200 GET "/api/toneforge/rounds?situation_id=$SID" "" "$SUPER"
expect '.data | length' '2'
expect '.data[0].candidates | length' '5'
RID="$(json '.data[0].id')"
C1="$(json '.data[0].candidates[0].id')"
C2="$(json '.data[0].candidates[1].id')"
OTHER="$(json '.data[1].candidates[0].id')"
step "다른 카드의 후보" 400 PUT "/api/toneforge/rounds/$RID/answer" "{\"candidate_ids\": [$OTHER]}" "$SUPER"
step "여러 개와 직접 입력" 200 PUT "/api/toneforge/rounds/$RID/answer" \
  "{\"candidate_ids\": [$C1, $C2], \"custom_text\": \" 직접 \", \"memo\": \"메모\"}" "$SUPER"
expect '[.data.candidates[] | select(.is_picked)] | length' '2'
expect '.data.custom_text' '직접'
step "다시 저장" 200 PUT "/api/toneforge/rounds/$RID/answer" "{\"candidate_ids\": [$C2]}" "$SUPER"
expect '[.data.candidates[] | select(.is_picked) | .position] | join(",")' '2'
expect '.data.custom_text' 'null'
step "없는 카드" 404 PUT /api/toneforge/rounds/999999999/answer '{"candidate_ids": []}' "$SUPER"

# ---- 새 버전 ----
add_version "$SID" 2
step "옛 버전 카드는 숨김" 200 GET "/api/toneforge/rounds?situation_id=$SID" "" "$SUPER"
expect '.data | length' '0'
step "상황 숫자" 200 GET /api/toneforge/situations "" "$SUPER"
expect ".data[] | select(.id == $SID) | [.version_no, .remaining_count, .answered_count] | join(\",\")" '2,0,1'
step "버전 목록" 200 GET "/api/toneforge/situations/$SID/versions" "" "$SUPER"
expect '[.data[].version_no] | join(",")' '2,1'
expect '.data[1] | [.answered_count, .picked_count, .picked_percent] | join(",")' '1,1,20'

expect_super_only GET /api/toneforge/situations
expect_super_only PUT "/api/toneforge/rounds/$RID/answer" '{"candidate_ids": []}'
ok "toneforge"
