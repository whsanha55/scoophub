"""시간표 정확도 비교 — 카카오 대중교통 경로와 POST /api/home/timetable 을 나란히 잰다 (#396).

사람이 승인 뒤 한 번 실행한다 (자동 실행·예약 없음). 기본은 dry-run — 비밀 값을 읽지 않고 아무것도 부르지 않는다.

대상: 역 좌표는 subway_stations 그대로, #396 실행 계획의 15쌍 (환승 0·1·2회, 직통 GTX·공항철도, 원거리).
호출 (쌍 N개, 1회 실행)
- 카카오 대중교통 경로 GET /v2/routing/publictraffic N건 — 스크립트가 쌍당 1건. 가장 빠른 경로(totalTime 최소)의 분·환승·요금
- 카카오 도보 GET /v2/routing/walk 2N건 — 시간표 API 가 점마다 가장 가까운 역까지 1건 부른다 (HomeFacade)
- 사이트 시간표 POST /api/home/timetable N건 — 슈퍼 JWT. cells[0][0] 의 minutes 와 경로 요약
오차 = 시간표 분 − 카카오 분. 카카오 환승 0회·1회·2회+ 로 나눠 중앙값·평균·최소·최대를 낸다.

비밀 값은 --live 에서만 --env-file (운영 backend/.env) 의 KAKAO_REST_API_KEY·JWT_SECRET 로 읽고 요청 헤더에만 쓴다
— 출력·파일에 적지 않는다. 슈퍼 JWT 는 scripts/deploy/smoke.sh 와 같은 HS256 5분짜리다.

실행 (저장소 어디서든)
  python3 scripts/home/accuracy.py                          # dry-run: 쌍과 호출 수만 본다
  python3 scripts/home/accuracy.py --live --out result.md   # 실제 호출 — 승인 뒤
  python3 scripts/home/accuracy.py --live --pairs "판교역,강남역;수서역,동탄역" --api-base http://127.0.0.1:20010
검사: python3 scripts/home/test_accuracy.py
"""

import argparse
import base64
import csv
import hashlib
import hmac
import json
import re
import statistics
import sys
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SCRIPTS = Path(__file__).resolve().parent.parent
STATIONS_CSV = SCRIPTS / "subway" / "data" / "subway_stations.csv"
DEFAULT_API_BASE = "http://127.0.0.1:20010"
DEFAULT_ENV_FILE = Path("/home/ubuntu/scoophub/backend/.env")  # 운영 .env 는 배포 클론에만 있다 (smoke.sh 와 같다)
KAKAO_BASE = "https://dapi.kakao.com"  # 카카오맵 REST API 호스트 — 백엔드 application.yml 의 KAKAO_DAPI_URL 기본값과 같다
KAKAO_TRANSIT_PATH = "/v2/routing/publictraffic"
KAKAO_WALK_PATH = "/v2/routing/walk"
SITE_TIMETABLE_PATH = "/api/home/timetable"
ENV_KEYS = ("KAKAO_REST_API_KEY", "JWT_SECRET")
JWT_SUB = "home-accuracy"
JWT_TTL_S = 300  # smoke.sh 와 같다
KAKAO_TIMEOUT_S = 10
SITE_TIMEOUT_S = 30  # 시간표 API 가 점마다 카카오 도보를 5초까지 기다린다
KST = timezone(timedelta(hours=9))
USER_AGENT = "scoophub-accuracy"
KAKAO_DAILY_QUOTA = 1_000  # 대중교통·도보 각 무료 쿼터 (HomeApiKindEnum 과 같다)

# #396 실행 계획의 15쌍 — 표시 이름은 '역' 까지. 좌표는 뒤의 '역' 을 떼 이름으로 subway_stations 에서 찾는다
PAIRS = [
    ("판교역", "강남역"), ("부평역", "강남역"), ("동천역", "강남역"), ("서초역", "판교역"), ("수서역", "동탄역"),
    ("시청역", "강남역"), ("건대입구역", "신림역"), ("노량진역", "판교역"), ("구로디지털단지역", "왕십리역"),
    ("광화문역", "기흥역"), ("김포공항역", "서울역"), ("강남역", "판교역"), ("신림역", "건대입구역"),
    ("왕십리역", "부평역"), ("동탄역", "수서역"),
]

# 탄 구간의 종류 — 카카오 응답 steps[].properties.type (BUS·SUBWAY·BUS_AND_SUBWAY). 숫자는 trafficType (1 지하철·2 버스)이고
# 3(도보) 이상은 탄 구간이 아니어서 환승 수에 넣지 않는다
TRANSIT_KINDS = {"BUS", "SUBWAY", "BUS_AND_SUBWAY", 1, 2}
KIND_LABEL = {"BUS": "버스", "SUBWAY": "지하철", "BUS_AND_SUBWAY": "버스+지하철"}
METHOD_LABEL = {"WALK": "도보", "TRANSIT": "대중교통", "ESTIMATE": "추정"}
TABLE_HEADERS = ("출발 → 도착", "카카오 분/환승/요금", "시간표 분", "차", "경로 요약")
BUCKETS = (("0회", lambda transfers: transfers == 0), ("1회", lambda transfers: transfers == 1),
           ("2회+", lambda transfers: transfers >= 2))


@dataclass(frozen=True)
class Station:
    id: int
    name: str
    lat: float
    lng: float


@dataclass(frozen=True)
class KakaoRoute:
    """가장 빠른 카카오 경로 — 초·환승·요금(원, 없으면 None)·탄 노선 이름"""
    seconds: int
    transfers: int
    fare: int | None
    lines: str

    @property
    def minutes(self) -> float:
        return self.seconds / 60


@dataclass(frozen=True)
class Leg:
    line: str
    from_station: str
    to_station: str
    stops: int


@dataclass(frozen=True)
class Access:
    station: str
    minutes: int | None
    method: str


@dataclass(frozen=True)
class SiteCell:
    """시간표 API 의 칸 — 전체 분·역→역 분·환승·탄 구간·추정 여부·양 끝 접근"""
    minutes: int | None
    subway_minutes: int | None
    transfers: int | None
    legs: list[Leg]
    estimated: bool
    start: Access
    end: Access


@dataclass
class Row:
    """한 쌍의 결과. kakao·site 은 None 이어도 되고, *_error 는 빈 문자열이면 정상이다"""
    origin: str
    destination: str
    kakao: KakaoRoute | None = None
    kakao_error: str = ""
    site: SiteCell | None = None
    site_error: str = ""

    @property
    def diff(self) -> float | None:
        """오차 = 시간표 분 − 카카오 분. 둘 다 잰 쌍만 있다"""
        if self.kakao is None or self.site is None or self.site.minutes is None:
            return None
        return self.site.minutes - self.kakao.minutes


@dataclass(frozen=True)
class Stats:
    n: int
    median: float
    mean: float
    min: float
    max: float


class AccuracyError(Exception):
    """요청 하나의 실패 — 상태 코드와 짧은 원인만 담는다 (토큰·키는 어디에도 적지 않는다)"""

    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status

    @property
    def down(self) -> bool:
        """카카오가 막혔다고 보는 조건 — 백엔드 HomeFacade 와 같다 (응답 없음·429·5xx). 남은 쌍은 더 부르지 않는다"""
        return self.status is None or self.status == 429 or self.status >= 500


# ── 역 좌표 ───────────────────────────────────────────────────────────────────────────────────────────────────────


def load_stations(path: Path = STATIONS_CSV) -> dict[str, list[Station]]:
    """CSV 이름 → 행. 신촌·양평은 다른 역이 같은 이름으로 두 행 있다"""
    stations: dict[str, list[Station]] = {}
    with open(path, encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            stations.setdefault(row["name"], []).append(Station(int(row["id"]), row["name"], float(row["lat"]), float(row["lng"])))
    return stations


def find_station(stations: dict[str, list[Station]], display: str) -> Station:
    """'판교역' → 판교 행. CSV 이름은 '역' 이 빠져 있고 서울역만 붙어 있다 (build.py 가 노선별 이름 중 많은 쪽을 쓴다).
    없거나 두 행이면 바로 끝낸다 — 다른 역 좌표로 재는 것보다 낫다"""
    key = display[:-1] if display.endswith("역") else display
    rows = stations.get(key) or stations.get(display)
    if not rows:
        raise SystemExit(f"{STATIONS_CSV.name} 에 '{display}' 역이 없다")
    if len(rows) > 1:
        raise SystemExit(f"'{display}' 은 {STATIONS_CSV.name} 에 {len(rows)}행 있다 (id {', '.join(str(r.id) for r in rows)}) — 다른 이름으로 골라야 한다")
    return rows[0]


def parse_pairs(text: str) -> list[tuple[str, str]]:
    """'판교역,강남역;수서역,동탄역' → [(판교역, 강남역), …]. 쉼표가 안 맞으면 바로 끝낸다"""
    pairs = []
    for item in text.split(";"):
        names = [name.strip() for name in item.split(",")]
        if len(names) == 1 and not names[0]:
            continue
        if len(names) != 2 or not all(names):
            raise SystemExit(f"--pairs 는 '출발,도착;출발,도착'이다: '{item}'")
        pairs.append((names[0], names[1]))
    if not pairs:
        raise SystemExit("--pairs 에 쌍이 없다")
    return pairs


# ── 카카오 대중교통 응답 ────────────────────────────────────────────────────────────────────────────────────────


def _num(value):
    """JSON 숫자만 통과한다 (bool 은 숫자로 세지 않는다)"""
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def _route_props(route) -> dict:
    """경로의 요약 — 카카오는 properties, 다른 응답 모양은 summary 에 둔다"""
    return route.get("properties") or route.get("summary") or {}


def _step_props(step) -> dict:
    return (step.get("properties") or step) if isinstance(step, dict) else {}


def _step_kind(step):
    props = _step_props(step)
    return props.get("type") if props.get("type") is not None else props.get("trafficType")


def parse_transit(root) -> KakaoRoute | None:
    """가장 빠른 경로. routes 는 시간순이 아니어서 totalTime 최소를 직접 고른다 (백엔드 KakaoTransitClient 와 같다).
    경로가 하나도 없으면 None — 호출 실패가 아니라 측정 결과다"""
    if not isinstance(root, dict) or not isinstance(root.get("routes") or [], list):
        raise ValueError("대중교통 응답 모양이 다르다")
    timed = []
    for route in root.get("routes") or []:
        if (item := _timed_route(route)) is not None:
            timed.append(item)
    if not timed:
        return None
    seconds, route, props = min(timed, key=lambda item: item[0])
    fare = props.get("fare") if isinstance(props.get("fare"), dict) else {}
    fare_value = _num(fare.get("value"))
    if fare_value is None and isinstance(fare.get("regular"), dict):
        fare_value = _num(fare["regular"].get("total"))
    return KakaoRoute(int(seconds), _transfers(route, props), int(fare_value) if fare_value is not None else None, _lines(route, props))


def _timed_route(route) -> tuple[float, dict, dict] | None:
    """경로의 (totalTime 초, 경로, 요약) — 모양이 다르거나 시간이 없으면 None"""
    if not isinstance(route, dict):
        return None
    props = _route_props(route)
    seconds = _num(props.get("totalTime"))
    return (seconds, route, props) if seconds is not None else None


def _transfers(route: dict, props: dict) -> int:
    transfers = _num(props.get("transfers"))
    if transfers is not None:
        return int(transfers)
    # transfers 가 없으면 탄 구간 수 − 1 (첫 승차는 환승이 아니다)
    rides = sum(1 for step in route.get("steps") or route.get("sections") or [] if _step_kind(step) in TRANSIT_KINDS)
    return max(rides - 1, 0)


def _lines(route: dict, props: dict) -> str:
    """탄 노선 이름 순서 (예: '2호선 → 신분당선'). 연속한 같은 노선은 하나로. 없으면 경로 유형"""
    names = []
    for step in route.get("steps") or []:
        if _step_kind(step) not in TRANSIT_KINDS:
            continue
        vehicles = _step_props(step).get("vehicles") or []
        name = vehicles[0].get("name") if vehicles and isinstance(vehicles[0], dict) else None
        if name and (not names or names[-1] != str(name)):
            names.append(str(name))
    if names:
        return " → ".join(names)
    kind = props.get("type")
    return KIND_LABEL.get(kind, kind) if isinstance(kind, str) else ""


# ── 시간표 API 응답 ──────────────────────────────────────────────────────────────────────────────────────────────


def parse_site(root) -> SiteCell:
    """ApiResponse {success, data} 의 cells[0][0]. 모양이 다르면 ValueError — 요청 하나의 실패로 적고 계속한다"""
    if not isinstance(root, dict) or root.get("success") is not True:
        error = root.get("error") if isinstance(root, dict) else {}
        reason = str(error.get("message") or error.get("code") or "success 가 아니다") if isinstance(error, dict) else "success 가 아니다"
        raise ValueError(f"시간표 API 오류 응답: {reason[:100]}")
    try:
        cell = root["data"]["cells"][0][0]

        def access(value):
            return Access(value["station"]["name"], value.get("minutes"), value.get("method") or "")

        return SiteCell(
            minutes=cell.get("minutes"),
            subway_minutes=cell.get("subway_minutes"),
            transfers=cell.get("transfers"),
            legs=[Leg(leg["line"], leg["from_station"], leg["to_station"], leg["stops"]) for leg in cell["legs"]],
            estimated=bool(cell.get("estimated")),
            start=access(cell["start"]),
            end=access(cell["end"]),
        )
    except (KeyError, IndexError, TypeError) as e:
        raise ValueError(f"시간표 응답 모양이 다르다({type(e).__name__})") from None


def _describe_access(access: Access) -> str:
    label = METHOD_LABEL.get(access.method, access.method or "?")
    return f"{label} {access.minutes}분" if access.minutes is not None else label


def describe_site(cell: SiteCell) -> str:
    """칸의 경로 요약 — 접근 → 탄 구간 → 접근. 추정값이 섞였으면 적는다"""
    if cell.minutes is None:
        return "지하철로 이어지지 않음"
    parts = [_describe_access(cell.start)] + [f"{leg.line} {leg.from_station}→{leg.to_station}({leg.stops}정거장)" for leg in cell.legs]
    parts.append(_describe_access(cell.end))
    text = " → ".join(parts)
    if cell.subway_minutes is not None:
        text += f" · 역→역 {cell.subway_minutes}분"
        if cell.transfers:
            text += f"({cell.transfers}환승)"
    return text + (" · 추정 포함" if cell.estimated else "")


# ── 비밀 값·JWT ────────────────────────────────────────────────────────────────────────────────────────────────


def read_env(path: Path) -> dict[str, str]:
    """--live 에서만 부른다. 두 값만 돌려 주고 어디에도 적지 않는다 (smoke.sh 와 같은 파싱)"""
    found = {}
    try:
        lines = Path(path).read_text(encoding="utf-8").splitlines()
    except OSError as e:
        raise SystemExit(f"env 파일을 읽을 수 없다: {path} ({type(e).__name__})") from None
    for line in lines:
        for key in ENV_KEYS:
            if m := re.match(rf"^{key}=(.*)$", line.strip()):
                found[key] = m.group(1).strip().strip('"').strip("'")
    missing = [key for key in ENV_KEYS if not found.get(key)]
    if missing:
        raise SystemExit(f"env 파일에 {', '.join(missing)} (이)가 없다: {path}")
    return found


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def super_jwt(secret: str, now: int | None = None) -> str:
    """scripts/deploy/smoke.sh 의 슈퍼 JWT 를 그대로 옮겼다 — HS256, 5분, claim 은 sub·is_super·iat·exp (JwtService 와 같다)"""
    iat = int(time.time()) if now is None else now
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64(json.dumps({"sub": JWT_SUB, "is_super": True, "iat": iat, "exp": iat + JWT_TTL_S}, separators=(",", ":")).encode())
    signing = f"{header}.{payload}".encode()
    return f"{header}.{payload}." + _b64(hmac.new(secret.encode(), signing, hashlib.sha256).digest())


# ── 호출 ────────────────────────────────────────────────────────────────────────────────────────────────────────


def _point(name: str, station: Station) -> dict:
    return {"name": name, "lat": station.lat, "lng": station.lng}


def kakao_request(origin: Station, destination: Station, key: str) -> Request:
    """백엔드 KakaoTransitClient 와 같은 여섯 파라미터 — 카카오는 경도를 x, 위도를 y 로 부른다"""
    query = urlencode({"start_x": origin.lng, "start_y": origin.lat, "end_x": destination.lng, "end_y": destination.lat,
                       "input_coord": "WGS84", "output_coord": "WGS84"})
    return Request(f"{KAKAO_BASE}{KAKAO_TRANSIT_PATH}?{query}", headers={"Authorization": f"KakaoAK {key}", "User-Agent": USER_AGENT})


def site_request(origin_name: str, origin: Station, destination_name: str, destination: Station, api_base: str, token: str) -> Request:
    body = {"pins": [_point(origin_name, origin)], "destinations": [_point(destination_name, destination)]}
    return Request(f"{api_base.rstrip('/')}{SITE_TIMETABLE_PATH}", data=json.dumps(body).encode(), method="POST",
                   headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": USER_AGENT})


def _server_message(error: HTTPError) -> str:
    """오류 본문의 detail·message·msg 가 있으면 100자까지만 — 본문을 통째로 적지 않는다"""
    try:
        body = json.loads(error.read() or b"")
        message = body.get("detail") or body.get("message") or body.get("msg") if isinstance(body, dict) else None
    except (ValueError, AttributeError, OSError):
        return ""
    return f" — {str(message)[:100]}" if message else ""


def http_json(request: Request, timeout: int):
    """요청을 보내고 JSON 을 돌려준다. 실패는 상태 코드·원인 종류만 담은 AccuracyError — 예외 메시지에 토큰·키가 없다"""
    try:
        with urlopen(request, timeout=timeout) as response:
            return json.loads(response.read())
    except HTTPError as e:
        raise AccuracyError(f"HTTP {e.code}{_server_message(e)}", e.code) from None
    except (URLError, OSError, ValueError) as e:
        reason = e.reason if isinstance(e, URLError) else e
        raise AccuracyError(f"요청 실패({type(reason).__name__})") from None


def call_counts(pairs: int) -> tuple[int, int, int]:
    """(카카오 대중교통, 카카오 도보, 사이트 시간표)"""
    return pairs, 2 * pairs, pairs


def measure(pairs: list[tuple[str, str]], stations: dict[str, list[Station]], api_base: str, env: dict[str, str]) -> list[Row]:
    """쌍마다 카카오 1건·시간표 1건을 부른다. 진행은 stderr 에만 적는다 — stdout 에는 결과표만 남는다.
    토큰은 5분짜리라 쌍마다 새로 만든다 — 한 쌍이 30초까지 걸릴 수 있다.
    카카오가 막히거나(429·5xx·응답 없음) 사이트가 응답하지 않으면 남은 쌍은 부르지 않는다 — 비교가 안 되는데 쿼터만 쓰지 않는다.
    사이트의 HTTP 오류(401 등)는 쌍마다 적고 계속한다"""
    rows = []
    stopped = ""
    for origin_name, destination_name in pairs:
        origin, destination = find_station(stations, origin_name), find_station(stations, destination_name)
        row = Row(origin_name, destination_name)
        if stopped:
            row.kakao_error = row.site_error = f"부르지 않음 — 앞 쌍에서 {stopped}"
        else:
            try:
                row.kakao = parse_transit(http_json(kakao_request(origin, destination, env["KAKAO_REST_API_KEY"]), KAKAO_TIMEOUT_S))
            except (AccuracyError, ValueError) as e:
                row.kakao_error = str(e)
                if isinstance(e, AccuracyError) and e.down:
                    stopped = str(e)
            try:
                request = site_request(origin_name, origin, destination_name, destination, api_base, super_jwt(env["JWT_SECRET"]))
                row.site = parse_site(http_json(request, SITE_TIMEOUT_S))
            except (AccuracyError, ValueError) as e:
                row.site_error = str(e)
                if isinstance(e, AccuracyError) and e.status is None:
                    stopped = str(e)  # 상태 코드가 없으면 연결조차 안 된 것 — 사이트가 죽었다
        rows.append(row)
        print(f"[{len(rows)}/{len(pairs)}] {origin_name} → {destination_name}: 카카오 {kakao_cell(row)} | 시간표 {site_cell(row)}", file=sys.stderr)
    return rows


# ── 출력 ────────────────────────────────────────────────────────────────────────────────────────────────────────


def kakao_cell(row: Row) -> str:
    if row.kakao_error:
        return f"실패: {row.kakao_error}"
    if row.kakao is None:
        return "경로 없음"
    fare = f"{row.kakao.fare:,}" if row.kakao.fare is not None else "—"
    return f"{row.kakao.minutes:.1f} / {row.kakao.transfers} / {fare}"


def site_cell(row: Row) -> str:
    if row.site_error:
        return f"실패: {row.site_error}"
    if row.site is None:
        return "—"
    if row.site.minutes is None:
        return "이어지지 않음"
    return str(row.site.minutes)


def summary_cell(row: Row) -> str:
    if row.site_error:
        site = f"시간표 실패: {row.site_error}"
    else:
        site = describe_site(row.site) if row.site else "—"
    kakao = f" / 카카오 {row.kakao.lines}" if row.kakao is not None and row.kakao.lines else ""
    return site + kakao


def stats(values: list[float]) -> Stats | None:
    if not values:
        return None
    return Stats(len(values), statistics.median(values), statistics.fmean(values), min(values), max(values))


def summarize(rows: list[Row]) -> list[tuple[str, Stats | None]]:
    """카카오 환승 0회·1회·2회+·전체 — 둘 다 잰 쌍만 센다"""
    diffs = [(row.kakao.transfers, diff) for row in rows
             if row.kakao is not None and (diff := row.diff) is not None]
    return [(label, stats([diff for transfers, diff in diffs if pick(transfers)])) for label, pick in BUCKETS] + [
        ("전체", stats([diff for _, diff in diffs])),
    ]


def _signed(value: float | None) -> str:
    return f"{value:+.1f}" if value is not None else "—"


def _md(text: str) -> str:
    return str(text).replace("|", "\\|").replace("\n", " ")


def render_report(rows: list[Row], measured_at: datetime, api_base: str) -> str:
    out = [
        "## #396 시간표 정확도 비교 결과",
        "",
        f"측정 {measured_at:%Y-%m-%d %H:%M} KST · 사이트 `{api_base}` · {len(rows)}쌍 · "
        "오차 = 시간표 분 − 카카오 분 (시간표 분에는 승강장 2분×2 와 첫 승차·환승의 반배차 대기가 들어 있다)",
        "",
        "| " + " | ".join(TABLE_HEADERS) + " |",
        "|" + "---|" * len(TABLE_HEADERS),
    ]
    out += [f"| {row.origin} → {row.destination} | {kakao_cell(row)} | {site_cell(row)} | {_signed(row.diff)} | {_md(summary_cell(row))} |"
            for row in rows]
    out += ["", "### 오차 (시간표 − 카카오, 분)", "", "| 카카오 환승 | 쌍 | 중앙값 | 평균 | 최소 | 최대 |", "|---|---|---|---|---|---|"]
    for label, stat in summarize(rows):
        values = (stat.median, stat.mean, stat.min, stat.max) if stat else (None, None, None, None)
        out.append(f"| {label} | {stat.n if stat else 0} | " + " | ".join(_signed(value) for value in values) + " |")
    return "\n".join(out) + "\n"


def dry_run(pairs: list[tuple[str, str]], stations: dict[str, list[Station]], api_base: str) -> str:
    transit, walk, site = call_counts(len(pairs))
    out = [
        "#396 시간표 정확도 비교 — dry-run: 비밀 값을 읽지 않고 아무것도 부르지 않는다",
        "",
        f"대상 {len(pairs)}쌍 (좌표는 {STATIONS_CSV.relative_to(SCRIPTS.parent)} 그대로)",
    ]
    for i, (origin, destination) in enumerate(pairs, 1):
        a, b = find_station(stations, origin), find_station(stations, destination)
        out.append(f"  {i:2d}. {origin} → {destination}   ({a.name} {a.lat}, {a.lng} → {b.name} {b.lat}, {b.lng})")
    out += [
        "",
        f"호출 수 (--live 1회 실행, 사이트 {api_base.rstrip('/')})",
        f"  카카오 대중교통 경로 GET {KAKAO_TRANSIT_PATH}  {transit}건 (쌍당 1건, 스크립트)",
        f"  카카오 도보 GET {KAKAO_WALK_PATH}  {walk}건 (점당 1건, 시간표 API 내부)",
        f"  사이트 시간표 POST {SITE_TIMETABLE_PATH}  {site}건 (쌍당 1건, 슈퍼 JWT)",
        f"  카카오 합계 {transit + walk}건 — 일일 무료 쿼터 {KAKAO_DAILY_QUOTA:,}건(대중교통·도보 각각)의 "
        f"{transit / KAKAO_DAILY_QUOTA:.1%} · {walk / KAKAO_DAILY_QUOTA:.0%}",
        "",
        "실제로 재려면(승인 뒤): python3 scripts/home/accuracy.py --live [--out result.md]",
    ]
    return "\n".join(out) + "\n"


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="시간표 정확도 비교 (#396) — 기본은 dry-run, --live 로 실제 호출한다")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--live", action="store_true", help="카카오·사이트를 실제로 부른다 (승인 뒤 실행). 비밀 값은 이때만 읽는다")
    mode.add_argument("--dry-run", action="store_true", help="기본값 — 쌍과 호출 수만 출력한다")
    parser.add_argument("--out", metavar="FILE.md", help="결과표를 Markdown 파일로 저장한다 (--live)")
    parser.add_argument("--pairs", metavar='"출발,도착;출발,도착"', help=f"기본 {len(PAIRS)}쌍 대신 이 쌍을 잰다")
    parser.add_argument("--api-base", default=DEFAULT_API_BASE, help=f"사이트 주소 (기본 %(default)s)")
    parser.add_argument("--env-file", type=Path, default=DEFAULT_ENV_FILE,
                        help="KAKAO_REST_API_KEY·JWT_SECRET 이 있는 파일, --live 에서만 읽는다 (기본 %(default)s)")
    args = parser.parse_args(argv)
    pairs = parse_pairs(args.pairs) if args.pairs else list(PAIRS)
    stations = load_stations()
    if not args.live:
        if args.out:
            print("dry-run 에는 결과표가 없다 — --out 은 --live 와 함께 쓴다", file=sys.stderr)
        print(dry_run(pairs, stations, args.api_base), end="")
        return 0
    rows = measure(pairs, stations, args.api_base, read_env(args.env_file))
    report = render_report(rows, datetime.now(KST), args.api_base)
    print(report, end="")
    if args.out:
        Path(args.out).write_text(report, encoding="utf-8")
    failed = sum(1 for row in rows if row.kakao_error or row.site_error)
    print(f"{len(rows)}쌍 중 {failed}쌍 실패" + (f" → {args.out}" if args.out else ""), file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
