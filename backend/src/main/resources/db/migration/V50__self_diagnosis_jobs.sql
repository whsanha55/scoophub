-- V50: 자가진단 잡 3종 + 시스템 알림 라우트 (2026-12-08 담당자 승인 "자가발전")
-- news_retry_failed : LLM 재시도 소진으로 failed 가 된 기사를 되살려 재평가 (10분, 발행 15분 이내만 — 그 뒤는 stale 로 push 불가)
-- crawl_health      : 돌지 않는 잡·연속 실패 잡 탐지 → 자동 비활성 + 알림 (매일 07:00). #239(시세 수집 9일간 몰랐던 일)의 일반화
-- quiet_failure     : 수집은 되는데 알림이 0건인 파이프라인 탐지 (매일 09:00)
INSERT INTO crawl_schedule (crawler, job_id, schedule_type, schedules, description) VALUES
    ('news', 'news_retry_failed', 'cron', ARRAY['*/10 * * * *'], 'LLM 실패 기사 되살리기 — 발행 15분 이내 failed 를 pending 으로 (10분)'),
    ('system', 'crawl_health', 'cron', ARRAY['0 7 * * *'], '크롤 헬스 — 미실행·연속 실패 잡 자동 비활성 (매일 07:00)'),
    ('system', 'quiet_failure', 'cron', ARRAY['0 9 * * *'], '조용한 실패 탐지 — 수집은 되는데 알림 0건 (매일 09:00)')
ON CONFLICT (crawler, job_id) DO NOTHING;

-- 자가진단 알림 → Discord #일반 의 '🩺 시스템 자가진단' 스레드. topic_id NULL + topic_name 이면 첫 발송 때 스레드 자동 생성.
INSERT INTO notify_routes (category, purpose, channel, chat_id, topic_id, topic_name, enabled) VALUES
    ('system', '', 'discord', '1574596051136946320', NULL, '🩺 시스템 자가진단', true)
ON CONFLICT (category, purpose, channel) DO NOTHING;
