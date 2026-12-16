# 수도권 지하철 기준 데이터

사는곳 비교가 쓰는 지하철 그래프(역·노선·노선별 역·구간)를 공공 자료에서 만들고 운영 DB에 넣는 절차(#382, #384). 배경은 `docs/adr/0005-home-compare-rating-and-sources.md`, `docs/adr/0006-home-compare-stateless-timetable.md`, `backend/src/main/resources/db/migration/V55__subway.sql`의 주석, `build.py`의 머리말에 있다.

- 테이블 4개는 V55 마이그레이션이 만든다. 데이터는 마이그레이션이 넣지 않고 `data/*.csv`를 사람이 운영 DB에 넣는다.
- 시각표는 저장하지 않는다. `ride` 구간 시간과 배차를 뽑는 데만 쓴다.
- 정적 기준 데이터라 `created_at`·`updated_at`이 없다. 서버(`backend/src/main/kotlin/com/scoophub/home/service/HomeSubwayGraph.kt`의 `HomeSubwayGraphLoader`)는 그래프를 한 번 읽어 캐시하므로 데이터를 다시 넣으면 재시작해야 반영된다.
- 갱신은 사람이 한다. 앱 잡이나 크론을 달지 않는다.

## 구성

| 파일 | 역할 |
|---|---|
| `build.py` | 입력 파일 → 테이블마다 CSV 하나. 머리말에 입력·출력·실행 명령이 있다 |
| `test_build.py` | `build.py`의 파싱·역명 매칭·구간 규칙 자체 검사와 `data/subway_edges.csv`의 환승 기본값 비중 상한 검사 |
| `transfer_manual.csv` | 같은 승강장 환승 목록과 실측 환승 시간 행 ([수동 파일 형식](#수동-파일-형식)) |
| `address_manual.csv` | 운영사 자료에 없거나 고칠 역의 도로명주소 ([수동 파일 형식](#수동-파일-형식)) |
| `data/*.csv` | 빌드 결과. `subway_stations`·`subway_lines`·`subway_station_nodes`·`subway_edges`에 1:1 |
| `load.sql` | `data/*.csv`를 운영 DB에 넣는 `psql` 스크립트 ([운영 적재](#운영-적재)) |

2026-12 데이터의 규모는 노선 34(급행·지선 포함), 역 654, 노선별 역 1062, `ride` 구간 2074, `transfer` 구간 1330이다.

## 출처와 기준일

`build.py`의 DATA 디렉터리에 둘 파일이다. CP949인 파일은 인코딩을 바꾸지 않고 그대로 둔다.

| 파일 | 출처 | 쓰임 | 기준일·비고 |
|---|---|---|---|
| `stn_line.json` | 서울 열린데이터광장 OA-15442 「노선별 지하철역 정보」 | 노선별 역 목록·역 코드 | — |
| `stn_master.json` | 서울 열린데이터광장 OA-21232 「역사마스터 정보」 | 역 좌표 | — |
| `kric_run.xlsx` | 레일포털(KRIC) id=900 「표준데이터 운행정보(전체)」 | 평일 시각표 → `ride` 구간 시간(중앙값)·노선별 출근 시간대(07~09시) 배차 | 노선마다 평일 자료의 `데이터기준일자`가 가장 최신인 행만 쓴다. 그 값은 저장소에 남지 않으므로 다시 만들 때 확인해 이 표에 적는다 |
| `incheon2_*.csv` | 공공데이터포털 15051210(평일상선)·15051208(평일하선) 「인천교통공사_2호선 열차운행시각표」 | KRIC에 없는 인천2호선의 `ride`·배차 | CP949 |
| `transfer.csv` | 공공데이터포털 15044419 「서울교통공사_환승역거리 소요시간 정보」 | `transfer` 구간의 시간·거리 | 145행. 게시 기준일 2026-08-31(2026-12-16 조회, `_20260831` 파일). CP949. 소요시간은 최단 환승거리 ÷ 1.2 m/s |
| `seoul_dist.csv` | 서울 열린데이터광장 OA-12034 「서울교통공사_역간거리」 | 1~8호선 `ride` 거리 | CP949 |
| `korail_dist.csv` | 공공데이터포털 15081858 「국가철도공단_코레일 역간거리」 | 코레일 구간 `ride` 거리 | CP949 |
| `bjd/**/*.shp` | 브이월드 「행정구역_읍면동(법정동)」 LSMD_ADM_SECT_UMD, 서울·인천·경기·강원·충남 | 역 좌표가 든 법정동 코드 | 로그인 필요, 압축 해제. 경계는 저장하지 않는다 |
| `kric_station.xlsx` | 레일포털(KRIC) id=32 「전체_도시철도역사정보」 | 역 좌표·도로명주소 | — |
| `incheon_addr.csv` | 공공데이터포털 15043811 「인천교통공사_인천지하철 역 주소 및 전화번호」 | 인천교통공사 역 주소 | 2026-07 검단·서해구 반영. CP949 |
| `address_manual.csv` | 저장소 | 위 두 파일에 없거나 고칠 역(GTX-A 등)의 주소 | 출처 URL과 조회 시점은 행마다 있다 |
| `transfer_manual.csv` | 저장소 | 같은 승강장 환승 목록, 실측 환승 시간 행 | 출처 URL과 파일명은 행마다 있다 |

GTX-A는 KRIC에 없다. `ride` 시간은 운영사 역별 평일 시간표(<https://www.gtx-a.com/trainT.do>, 2026-12 조회, 분 단위)에서 옮겨 `build.py`의 `GTX_A_RIDES`에 적었고, 주소는 운영사 역 정보(<https://www.gtx-a.com/stationIF.do?lineCd=L08>)에서 `address_manual.csv`에 넣었다. 서울역~수서 직결은 2027년 예정이라 그래프도 북부·남부로 나뉘어 있다.

`data/`의 역·노선·노선별 역은 2026-12-15에 커밋한 것이다(`git log -- scripts/subway/data`). 환승 시간 값은 2026-12-16에 서울교통공사 「서울 도시철도 환승정보」(공공데이터포털 15098252, `_20260901` 파일, 하차 위치 → 승차 위치 소요시간)로 보강했다(#398).

## 다시 만들기

입력 파일은 저장소에 두지 않는다(#384). 위 표의 파일을 한 디렉터리(DATA)에 모은 뒤:

```bash
cd scripts/subway
uv run --with openpyxl,pyshp,shapely,pyproj python build.py DATA OUT   # OUT 에 CSV 4개
python3 test_build.py                                                  # ok 와 환승 기본값 비중
diff -r OUT data                                                       # 바뀐 줄을 출처 변경과 대응시킨다
```

- `build.py`는 표준 출력이 아니라 표준 오류에 요약(노선·역·구간 수, 노선별 배차, 시각표 역명 미매칭, `ride` 구간이 없는 노선별 역)을 찍는다. 멈추는 경우는 좌표 없음·법정동 경계 밖·도로명주소 없음·`transfer_manual.csv`에서 못 찾은 환승(노선 조합)이나 역이다.
- id는 `build.py`가 노드를 정렬한 순서에서 정해진다. 급행·지선 노드는 일반 노드와 같은 역 코드를 지니며, V55 주석대로 데이터를 다시 만들 때 id를 이어받는 기준은 `(line_id, station_code)`이다. id가 바뀌면 `subway_edges`도 함께 바뀌므로 네 테이블을 항상 한 번에 넣는다([운영 적재](#운영-적재)).
- 바뀐 줄이 설명되지 않으면 커밋하지 않는다. 역 이름이 바뀌었으면 `build.py`의 `ALIAS`·`SAME_STATION_ALIAS`·`ADDR_ALIAS`, 환승 노선 이름이 바뀌었으면 `CSV_LINE`·`CSV_STATION_LINE`을 먼저 본다.
- 결과를 `data/`에 복사해 커밋한다. `python3 test_build.py`는 `data/subway_edges.csv`도 읽으므로 커밋 전에 한 번 더 돌린다.

### 환승 구간만 다시 만들기

스크립트로 묶여 있는 것은 전체 빌드뿐이다. KRIC 원본을 당장 구할 수 없어 환승 값(`transfer_manual.csv`, 공공데이터포털 15044419 파일)만 바뀌었을 때 쓴 방법이며(#398), 노드·역·노선이 바뀌었으면 쓰지 않는다.

1. 노드를 `data/subway_station_nodes.csv`·`subway_lines.csv`·`subway_stations.csv`로 재구성한다. 노드 순서는 파일 순서 그대로이고, 노선명은 `build.py`의 `LINES`에서 표시명(`2호선`, `9호선 급행`)으로 찾는다. 급행·직통 노드(`LINES` 코드가 `_EXPRESS`·`_DIRECT`로 끝난다)는 같은 역의 일반 노드를 `of`로 가리킨다.
2. 15044419 파일(145행)을 `transfer.csv`로 두고, `transfer_manual.csv`를 `seconds`가 빈 행(같은 승강장)과 있는 행(실측)으로 나눠 `build.py`의 `transfer_edges(rows, nd, same_platform, measured)`를 부른다.
3. 실측 행을 빼고 만든 결과가 커밋된 환승 구간(`kind = 'transfer'` 1,330행)과 모두 같은지 먼저 확인한다. 다르면 노드 재구성이나 입력이 틀린 것이므로 멈춘다.
4. ride 행과 id는 그대로 두고 환승 행의 `duration_seconds`·`distance_m`·`is_fallback`만 바꿔 `data/subway_edges.csv`에 쓰고 `python3 test_build.py`를 돌린다.

## 운영 적재

V55가 적용된 DB여야 한다. `psql`은 클라이언트 쪽 파일을 읽으므로 `data/` 디렉터리에서 실행한다(`load.sql` 머리말).

### 빈 테이블에 처음 넣기

DB에 `psql`로 직접 붙을 수 있으면 `data/` 디렉터리에서:

```bash
cd scripts/subway/data
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ../load.sql
```

운영에서 앱은 외부 네트워크 `infra`의 `infra-postgres-1` 컨테이너에 붙는다(`backend/docker-compose.yml`의 `networks.infra.external`, `backend/deploy.sh`의 `flyway_version`). 호스트에서 그 DB로 직접 붙지 않고 파일을 컨테이너에 복사해 안에서 실행한다. 사용자·DB는 `jjong`·`scoophub`다.

```bash
docker exec infra-postgres-1 mkdir -p /tmp/subway/data
docker cp scripts/subway/load.sql infra-postgres-1:/tmp/subway/load.sql
docker cp scripts/subway/data/. infra-postgres-1:/tmp/subway/data
docker exec -w /tmp/subway/data infra-postgres-1 psql -U jjong -d scoophub -v ON_ERROR_STOP=1 -f ../load.sql
docker exec infra-postgres-1 rm -r /tmp/subway
```

### 다시 넣기

`load.sql`은 지우지 않고 넣기만 하므로, 데이터가 이미 있으면 같은 트랜잭션에서 먼저 지운다. `load.sql`은 고치지 않고, `BEGIN;` 대신 "선언 + DELETE"로 시작하는 임시 파일을 만들어 실행한다.

```bash
cd scripts/subway/data
{ echo 'BEGIN;'; echo 'DELETE FROM subway_edges; DELETE FROM subway_station_nodes; DELETE FROM subway_lines; DELETE FROM subway_stations;'; grep -v '^BEGIN;$' ../load.sql; } > /tmp/subway-load.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /tmp/subway-load.sql
```

컨테이너 형태는 임시 파일과 CSV를 위와 같이 복사한 뒤 `docker exec -w /tmp/subway/data infra-postgres-1 psql -U jjong -d scoophub -v ON_ERROR_STOP=1 -f /tmp/subway-load.sql`로 실행한다.

- 지우는 순서는 `subway_edges` → `subway_station_nodes` → `subway_lines`·`subway_stations`(외래 키 역순)다.
- 환승 값만 바뀌어 노드가 그대로라면(예: #398) `subway_edges`만 지우고 `\copy subway_edges ...` 한 줄만 넣어도 된다. 노드 id가 하나라도 바뀌면 네 테이블을 함께 넣는다.
- 넣은 뒤 [무결성 확인 SQL](#무결성-확인-sql)로 확인하고 백엔드를 재시작한다. 재시작 전에는 옛 그래프로 응답한다.
- 한 트랜잭션이라 중간에 실패하면(`-v ON_ERROR_STOP=1`) 지운 것까지 함께 돌려져 이전 데이터가 그대로 남는다. 처음 넣기에서는 빈 테이블로 남는다. 재시작하지 말고 원인을 고친 뒤 다시 넣는다(캐시된 그래프는 재시작 전까지 쓰인다).

### 되돌리기

데이터는 모두 git에 있으므로 이전 커밋의 CSV로 "다시 넣기"를 그대로 한다. 스키마(V55)는 되돌리지 않는다.

```bash
repo=~/workspace/scoophub    # 저장소 경로
prev=19d8f16                 # 되돌릴 커밋. git -C "$repo" log --oneline -- scripts/subway/data 로 고른다 (19d8f16은 #384의 데이터 커밋)
mkdir -p /tmp/subway-prev
for t in subway_stations subway_lines subway_station_nodes subway_edges; do git -C "$repo" show "$prev:scripts/subway/data/$t.csv" > "/tmp/subway-prev/$t.csv"; done
cd /tmp/subway-prev
{ echo 'BEGIN;'; echo 'DELETE FROM subway_edges; DELETE FROM subway_station_nodes; DELETE FROM subway_lines; DELETE FROM subway_stations;'; grep -v '^BEGIN;$' "$repo/scripts/subway/load.sql"; } > /tmp/subway-load.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /tmp/subway-load.sql   # 뒤에 백엔드 재시작
```

컨테이너 형태는 `/tmp/subway-prev`의 CSV와 `/tmp/subway-load.sql`을 복사한 뒤 `docker exec -w /tmp/subway-prev infra-postgres-1 psql -U jjong -d scoophub -v ON_ERROR_STOP=1 -f /tmp/subway-load.sql`로 실행한다.

## 무결성 확인 SQL

적재 뒤 운영 DB에서 실행한다. 2026-12 데이터의 기대값을 함께 적었다(데이터를 다시 만들었으면 `wc -l data/*.csv`에서 1을 뺀 값과 맞는지 본다).

```sql
-- 행 수: 654 · 34 · 1062 · 3404 (ride 2074 + transfer 1330)
select 'stations' as t, count(*) from subway_stations
union all select 'lines', count(*) from subway_lines
union all select 'nodes', count(*) from subway_station_nodes
union all select 'edges', count(*) from subway_edges
union all select 'ride', count(*) from subway_edges where kind = 'ride'
union all select 'transfer', count(*) from subway_edges where kind = 'transfer';

-- 고립 노드: 어느 구간에도 속하지 않는 노선별 역. 0행이어야 한다
select n.id, s.name, l.name
from subway_station_nodes n
join subway_stations s on s.id = n.station_id
join subway_lines l on l.id = n.line_id
where not exists (
    select 1 from subway_edges e where e.from_node_id = n.id or e.to_node_id = n.id
);

-- 기본값 비율: ride 는 0건, transfer 는 test_build.py 의 MAX_TRANSFER_FALLBACK_RATIO(0.75) 이하여야 한다.
-- 2026-12: 936 / 1330 / 0.704. 936건의 구성 — 같은 노선 일반 ↔ 급행·직통 30초 558, 다른 노선 같은 승강장 30초 70 (transfer_manual.csv),
-- 실측 행의 반대 방향(같은 값) 52, 환승 CSV 원본의 반대 방향 값 76, 같은 역 최악값 40, CSV 전체 최악값 140
select count(*) filter (where is_fallback) as fallback, count(*) as total,
       round(count(*) filter (where is_fallback)::numeric / count(*), 3) as ratio
from subway_edges
where kind = 'transfer';

select count(*) as ride_fallback from subway_edges where kind = 'ride' and is_fallback;   -- 0

-- 파일과 값이 같은지: 아래 SQL의 합이 awk -F, 'NR>1 {s += $5} END {print s}' data/subway_edges.csv 와 같아야 한다
select sum(duration_seconds) from subway_edges;
```

`python3 test_build.py`는 저장소 쪽 파일에 같은 비중 검사를 하며 비중을 인쇄한다. 중복·자기 자신으로 가는 구간·역이 없는 노드는 V55의 `UNIQUE`·`CHECK`·외래 키가 막는다.

## 수동 파일 형식

### `transfer_manual.csv`

열: `station,line_a,line_b,source_url,note,seconds`. 노선명은 `build.py`의 `LINES` 키(`02호선`, `수인분당선`, `경의선`, `02호선 성수지선` …)로 쓴다. 역명은 그래프의 역 이름(예: `총신대입구`)으로 쓴다.

- `seconds`가 비어 있으면 같은 승강장 환승이다. 두 노선 사이 양방향을 30초(`SAME_LINE_TRANSFER_S`)로 둔다. 선로 공용·대면 환승만 적는다.
- `seconds`가 있으면 `line_a → line_b` 방향의 환승 시간(초)이다. 환승 CSV 원본·보완 값보다 앞선다. 양쪽 방향을 적으려면 두 행을 적는다. 한쪽 방향 행만 있으면 반대 방향은 같은 값을 쓰고 `is_fallback`으로 둔다(#398).
- 그래프에 없는 역·노선 조합이면 `build.py`가 멈춘다. 값마다 출처 URL과 단위(초), 파일명·조회 시점을 적는다.

### `address_manual.csv`

열: `line,station,road_address,source_url,note`. 역의 도로명주소는 다음 순서로 정한다(`build.py`의 `add_address`).

1. `address_manual.csv` — 노선별 역(노선 순서)의 (노선, 역명)으로 처음 찾은 값.
2. `incheon_addr.csv`.
3. `kric_station.xlsx` — 이름이 같고 1.5km(`ADDR_MATCH_M`) 안인 행 중 역 좌표에 가장 가까운 행.

주소가 없는 역이 있으면 멈춘다. 옛 행정구역이나 지번으로 보이는 주소는 경고만 하므로, 경고가 나온 역은 이 파일로 덮는다.

## 갱신이 필요한 신호

- KRIC 「표준데이터 운행정보」 개정: 시각표가 바뀌면 `ride` 시간·배차가 바뀐다. 노선별 최신 `데이터기준일자`를 확인한다.
- 노선 신설·개통·연장, 역 신설·폐역·개명: 서울 열린데이터 OA-15442·OA-21232와 KRIC 역사정보를 다시 내려받는다. GTX-A 서울역~수서 개통 때는 `GTX_A_RIDES`에 구간을 더한다. 법정동이 바뀌면(신설 구 등) 브이월드 SHP도 다시 받는다.
- 인천교통공사 시각표 개정, 인천 역 주소 파일 개정.
- 서울교통공사 환승 자료 개정(15044419) 또는 「서울 도시철도 환승정보」(15098252) 새 파일: 환승 시간·거리가 바뀐다. `transfer_manual.csv`의 실측 행도 새 파일로 다시 확인한다.
- `python3 test_build.py`가 기본값 비중 상한에 걸리거나, 시간표 역명 미매칭·주소 확인 경고가 새로 나올 때.
