#!/usr/bin/env bash
# 서브폰 알림 기록: 자동화(suto_writer) 가 넣은 알림을 오너만 상태·검색어로 조회.
source "$(dirname "$0")/lib.sh"

U="$(unique)"
SUPER="$(auth "$(login super)")"
URL="/api/suto/owner/phone-notices"

sql "SET ROLE suto_writer;
  INSERT INTO suto_phone_notice (notice_key, app, sender, body, received_at, state, reason) VALUES
    ('a$U', '문자', '1588', '당첨 안내 $U', NOW(), '보냄', '당첨 안내'),
    ('b$U', '인스타', 'someone', '좋아요 $U', NOW() - INTERVAL '1 minute', '안 보냄', '좋아요')" >/dev/null

step "검색" 200 GET "$URL?q=$U" "" "$SUPER"
expect '[.data[].app] | join(",")' '문자,인스타'
step "상태로 거르기" 200 GET "$URL?q=$U&state=%EB%B3%B4%EB%83%84" "" "$SUPER"
expect '[.data[] | .app + ":" + .reason] | join(",")' '문자:당첨 안내'
step "없는 상태" 400 GET "$URL?state=x" "" "$SUPER"

expect_super_only GET "$URL"
ok "suto-phone"
