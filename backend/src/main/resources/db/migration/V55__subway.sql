-- V55: 수도권 지하철 그래프 (#382). 테이블만 만든다.
-- 데이터는 scripts/subway/data/*.csv (테이블마다 파일 하나, id 포함)를 운영 DB에 손으로 한 번 넣는다 (scripts/subway/load.sql).
-- 역↔역 소요시간과 시각표는 저장하지 않는다. 경로 계산은 subway_edges 의 최단경로에
-- 탈 때와 갈아탈 때마다 그 노선 headway_seconds 의 절반(대기)을 더한다.
-- 정적 기준 데이터라 created_at·updated_at 을 두지 않는다.

-- 검색용 역. 환승역은 역 하나에 노선별 역이 여럿 달린다. 동명역(양평 5호선/경의중앙선 등)이 있어 이름은 고유하지 않다
CREATE TABLE subway_stations (
    id           BIGINT PRIMARY KEY,
    name         TEXT NOT NULL,
    lat          DOUBLE PRECISION NOT NULL,
    lng          DOUBLE PRECISION NOT NULL,
    bjd_code     TEXT NOT NULL,   -- 10자리 법정동 코드 (읍·면 지역은 읍·면 코드)
    road_address TEXT NOT NULL    -- 도로명주소. 환승역은 노선마다 주소가 달라 노선 순서상 첫 노선의 값
);

-- 급행·직통(9호선 급행, 1호선 경인급행 …)과 2호선 지선(성수지선·신정지선)도 각각 노선 하나로 둔다
CREATE TABLE subway_lines (
    id              BIGINT PRIMARY KEY,
    code            TEXT NOT NULL UNIQUE,   -- L2, L9_EXPRESS, SUIN_BUNDANG …
    name            TEXT NOT NULL,          -- 2호선, 9호선 급행, 수인분당선 …
    headway_seconds INT NOT NULL CHECK (headway_seconds > 0)  -- 평일 07~09시 배차 간격
);

-- 노선별 역
CREATE TABLE subway_station_nodes (
    id           BIGINT PRIMARY KEY,
    station_id   BIGINT NOT NULL REFERENCES subway_stations (id),
    line_id      BIGINT NOT NULL REFERENCES subway_lines (id),
    station_code TEXT NOT NULL,   -- 서울시 역 코드(OA-15442 STATION_CD). 급행·지선 노드는 일반 노드와 같은 코드. 데이터를 다시 만들 때 id 를 이어받는 기준
    UNIQUE (station_id, line_id),
    UNIQUE (line_id, station_code)
);

-- 열차 이동(ride: 다음 정차역까지, 그 역 정차 포함)과 환승 도보(transfer). 방향마다 한 행
-- is_fallback: 환승 CSV에 그 방향이 없어 채운 환승 구간 (반대 방향 값, 같은 역 또는 CSV 전체의 가장 오래 걸리는 값,
--              같은 노선 일반↔급행·같은 승강장 환승(scripts/subway/transfer_manual.csv) 고정값)
CREATE TABLE subway_edges (
    id               BIGINT PRIMARY KEY,
    from_node_id     BIGINT NOT NULL REFERENCES subway_station_nodes (id),
    to_node_id       BIGINT NOT NULL REFERENCES subway_station_nodes (id),
    kind             TEXT NOT NULL CHECK (kind IN ('ride', 'transfer')),
    duration_seconds INT NOT NULL CHECK (duration_seconds > 0),
    distance_m       NUMERIC(10, 2) CHECK (distance_m >= 0),
    is_fallback      BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (from_node_id, to_node_id, kind),
    CHECK (from_node_id <> to_node_id)
);
