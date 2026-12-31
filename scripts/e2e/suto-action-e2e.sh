#!/usr/bin/env bash
# 응모 행동 기록: 자동화(suto_writer) 가 넣은 행동을 오너만 타입·플랫폼으로 조회.
source "$(dirname "$0")/lib.sh"

SUPER="$(auth "$(login super)")"
URL="/api/suto/owner/actions"
ITEM="$(sql "INSERT INTO suto_item (board, ext_key, title) VALUES ('suto', 'act$(unique)', '행동 기록 E2E') RETURNING id" | grep -Eo '^[0-9]+' | head -1)"

sql "SET ROLE suto_writer;
  INSERT INTO suto_action (item_id, acted_at, platform, action, result, source, detail) VALUES
    ($ITEM, NOW(), 'instagram', 'follow', 'ok', 'script', '{\"account\":\"brand\"}'),
    ($ITEM, NOW() - INTERVAL '1 minute', 'form', 'submit', 'ok', 'agent', '{\"fields\":[\"이름\"]}')" >/dev/null

step "항목의 행동" 200 GET "$URL?itemId=$ITEM" "" "$SUPER"
expect '[.data[].action] | join(",")' 'follow,submit'
step "플랫폼으로 거르기" 200 GET "$URL?itemId=$ITEM&platform=form" "" "$SUPER"
expect '[.data[] | .action + ":" + .detail.fields[0]] | join(",")' 'submit:이름'
step "이벤트별" 200 GET "$URL/events" "" "$SUPER"
expect "[.data.events[] | select(.item_id == $ITEM) | (.completed | tostring), (.actions[].action)] | join(\",\")" 'false,submit,follow'
step "없는 날짜" 400 GET "$URL?from=yesterday" "" "$SUPER"

expect_super_only GET "$URL"
expect_super_only GET "$URL/summary"
expect_super_only GET "$URL/events"
ok "suto-action"
