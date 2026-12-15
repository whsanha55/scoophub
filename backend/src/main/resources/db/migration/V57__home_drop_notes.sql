-- V57: 사는곳 비교 노트 제거 (#385) — 시간표 API 는 요청 본문으로 핀·목적지를 받고 상태를 갖지 않는다.
-- 노트·목적지·후보지·측정 표본과 출근 슬롯 측정 잡을 지운다. 입력 이력은 브라우저(localStorage)에 둔다.
-- 지하철 그래프(subway_*)와 카카오 일일 사용량(home_api_usage)은 남긴다. 되돌리지 않는다(앞으로 고친다).
DROP TABLE home_leg_sample;
DROP TABLE home_candidate;
DROP TABLE home_destination;
DROP TABLE home_note;

DELETE FROM crawl_schedule WHERE crawler = 'home' AND job_id = 'home_measure';
