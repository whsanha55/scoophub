-- V53: 백테스트 실행 기록 — 전략·파라미터·구간·지표·에쿼티 곡선을 저장해 실험을 재현·비교한다 (자가발전 '주식 백테스트 엔진' 1단계).
-- equity 는 [[yyyy-mm-dd, nav], …] (OOS 또는 전체 구간 일별), detail 은 walk-forward 창·파라미터 선택 횟수 등.
CREATE TABLE backtest_run (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    strategy_id TEXT NOT NULL,
    family      TEXT NOT NULL,
    mode        TEXT NOT NULL,                 -- full | walk_forward
    params      JSONB NOT NULL,
    grid        JSONB NOT NULL DEFAULT '{}',
    metrics     JSONB NOT NULL,
    equity      JSONB NOT NULL,
    detail      JSONB NOT NULL DEFAULT '{}',
    start_date  DATE,
    end_date    DATE,
    tickers     INT NOT NULL DEFAULT 0,
    duration_ms INT NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_backtest_run_created ON backtest_run (created_at DESC);
