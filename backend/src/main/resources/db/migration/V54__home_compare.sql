-- V54: 사는곳 비교 — 후보 주거지와 목적지 사이 이동 시간·비용을 재서 비교한다 (ADR-0005).
-- 금액 단위: 주거 비용은 만원(_wan), 교통 비용은 원(_won). 둘 다 정수다.
-- 감사 필드(created_at·updated_at)는 DB 기본값, measured_at·last_opened_at 은 앱의 Clock 으로 채운다 (LOCAL.md).
CREATE TABLE home_note (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title              TEXT NOT NULL,
    weight_time        DOUBLE PRECISION NOT NULL DEFAULT 0.4,  -- 평점 가중치 (시간·비용·주거)
    weight_cost        DOUBLE PRECISION NOT NULL DEFAULT 0.4,
    weight_home        DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    budget_monthly_wan INT,                                    -- 월 총비용 예산 (선택)
    settings           JSONB NOT NULL DEFAULT '{}',            -- 자차 연비·유류비, 전월세 전환율
    last_opened_at     TIMESTAMPTZ,                            -- 최근 14일 안에 열린 노트만 잰다
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE home_destination (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    note_id         BIGINT NOT NULL REFERENCES home_note (id) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    place_name      TEXT NOT NULL DEFAULT '',                  -- 장소 검색 결과의 이름
    address         TEXT NOT NULL DEFAULT '',
    lat             DOUBLE PRECISION NOT NULL,
    lng             DOUBLE PRECISION NOT NULL,
    visits_per_week INT NOT NULL DEFAULT 5,
    arrive_time     TIME NOT NULL DEFAULT '08:30',             -- KST
    max_minutes     INT,                                       -- 편도 최대 허용 시간 (선택)
    mode            TEXT NOT NULL DEFAULT 'TRANSIT',           -- TRANSIT | CAR
    parking_won     INT,                                       -- 자차: 방문 1회 주차비 (원)
    enabled         BOOLEAN NOT NULL DEFAULT true,
    sort_order      INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE home_candidate (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    note_id     BIGINT NOT NULL REFERENCES home_note (id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    kind        TEXT NOT NULL,                     -- 아파트·빌라·오피스텔·단독
    place_name  TEXT NOT NULL DEFAULT '',
    address     TEXT NOT NULL DEFAULT '',
    lat         DOUBLE PRECISION NOT NULL,
    lng         DOUBLE PRECISION NOT NULL,
    deposit_wan INT NOT NULL,
    rent_wan    INT NOT NULL,
    fee_wan     INT NOT NULL DEFAULT 0,
    home_score  DOUBLE PRECISION,                  -- 사용자가 직접 매긴 주거 점수 0~5 (선택)
    memo        TEXT NOT NULL DEFAULT '',
    sort_order  INT NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 표본 한 행 = 한 구간·수단·슬롯·날짜. NOW(지금 측정)·PRED(자차 예측)은 같은 날 다시 재면 덮어쓴다.
-- 원시 응답은 저장하지 않는다 — 분·원·환승 수·거리·짧은 요약과 카카오맵 열기 주소만 둔다 (ADR-0005).
CREATE TABLE home_leg_sample (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    candidate_id   BIGINT NOT NULL REFERENCES home_candidate (id) ON DELETE CASCADE,
    destination_id BIGINT NOT NULL REFERENCES home_destination (id) ON DELETE CASCADE,
    mode           TEXT NOT NULL,                  -- TRANSIT | CAR
    slot           VARCHAR(4) NOT NULL,            -- 0730·0800·0830·0900 (출근 슬롯) | NOW | PRED
    measured_date  DATE NOT NULL,                  -- KST 기준 측정일
    minutes        INT NOT NULL,                   -- 편도 소요 시간
    fare_won       INT,                            -- 편도 요금 (자차는 유류비+통행료)
    distance_m     INT,
    transfers      INT,
    summary        TEXT NOT NULL DEFAULT '',       -- 경로 요약 (환승·노선·도보)
    landing_url    TEXT NOT NULL DEFAULT '',       -- 카카오맵 길찾기 화면 주소
    provider       TEXT NOT NULL DEFAULT 'kakao',
    measured_at    TIMESTAMPTZ NOT NULL
);

CREATE TABLE home_api_usage (
    usage_date DATE NOT NULL,
    api_kind   TEXT NOT NULL,
    call_count INT NOT NULL DEFAULT 0,
    PRIMARY KEY (usage_date, api_kind)
);

-- FK 컬럼 인덱스: CASCADE 삭제와 노트별 조회에 쓴다 (Unique Index 는 candidate_id 접두로 겸용)
CREATE UNIQUE INDEX ux_home_leg_sample_slot ON home_leg_sample (candidate_id, destination_id, mode, slot, measured_date);
CREATE INDEX ix_home_leg_sample_destination ON home_leg_sample (destination_id);
CREATE INDEX ix_home_destination_note ON home_destination (note_id);
CREATE INDEX ix_home_candidate_note ON home_candidate (note_id);

-- 측정 잡 시드 — 완성 전에는 꺼 둔다 (시스템 관리 화면의 스케줄 패널에서 켠다). cron 은 Asia/Seoul.
INSERT INTO crawl_schedule (crawler, job_id, schedule_type, schedules, enabled, description) VALUES
    ('home', 'home_measure', 'cron', ARRAY['30 7 * * 1-5', '0 8 * * 1-5', '30 8 * * 1-5', '0 9 * * 1-5'], false,
     '사는곳 비교 — 평일 출근 슬롯 대중교통 측정')
ON CONFLICT (crawler, job_id) DO NOTHING;
