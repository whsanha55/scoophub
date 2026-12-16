"""수도권 지하철 그래프(역·노선·노선별 역·구간)를 만든다 (#382).

입력 (DATA 디렉터리)
- stn_line.json   서울 열린데이터 OA-15442 「노선별 지하철역 정보」 JSON 내려받기. 노선별 역 목록
- stn_master.json 서울 열린데이터 OA-21232 「역사마스터 정보」 JSON 내려받기. 좌표
- kric_run.xlsx   레일포털 KRIC id=900 「표준데이터 운행정보(전체)」. 평일 시각표 → ride 구간 시간, 노선별 출근 시간대 배차
- incheon2_*.csv  공공데이터포털 15051210(평일상선)·15051208(평일하선) 「인천교통공사_2호선 열차운행시각표」 (CP949).
                  KRIC에 인천2호선 시각이 없어 같은 방식으로 ride 구간 시간·배차를 뽑는다
- transfer.csv    공공데이터포털 15044419 「서울교통공사_환승역거리 소요시간 정보」 (CP949) → transfer 구간
- seoul_dist.csv  서울 열린데이터 OA-12034 「서울교통공사_역간거리」 (CP949). 1~8호선, 앞 역부터의 거리 → ride 거리
- korail_dist.csv 공공데이터포털 15081858 「국가철도공단_코레일 역간거리」 (CP949). 코레일 구간 → ride 거리
- bjd/**/*.shp    브이월드 「행정구역_읍면동(법정동)」 LSMD_ADM_SECT_UMD 서울·인천·경기·강원·충남 (로그인 필요, 압축 해제).
                  역 좌표가 든 법정동 판정에만 쓰고 경계는 저장하지 않는다
- kric_station.xlsx 레일포털 KRIC id=32 「전체_도시철도역사정보」 (전국도시철도역사정보표준데이터 최신판). 좌표·역사도로명주소 → 도로명주소
- incheon_addr.csv 공공데이터포털 15043811 「인천교통공사_인천지하철 역 주소 및 전화번호」 (CP949). 2026-07 검단·서해구 반영
위 두 파일에 없거나 고칠 역(GTX-A 등)은 저장소의 address_manual.csv (출처 URL 포함)
환승 CSV에 없는 같은 승강장 환승(선로 공용·대면 환승)은 저장소의 transfer_manual.csv (출처 URL 포함).
같은 파일에 seconds(초)를 적은 행은 그 방향(line_a → line_b)의 환승 시간 값이다 — 환승 CSV 원본·보완보다 우선하고 is_fallback 이 아니다.
반대 방향 행이 없으면 같은 값을 쓰고 is_fallback. 출처는 서울교통공사 「서울 도시철도 환승정보」(공공데이터포털 15098252): 하차 위치 → 승차 위치 소요시간

출력 (OUT 디렉터리, 저장소에는 data/): 테이블마다 CSV 하나 — subway_lines / subway_stations / subway_station_nodes / subway_edges
시각표는 저장하지 않는다. ride 구간 시간을 뽑는 데만 쓴다.

실행: uv run --with openpyxl,pyshp,shapely,pyproj python build.py DATA OUT
검사: python test_build.py
"""

import csv
import json
import math
import re
import statistics
import sys
from collections import Counter, defaultdict
from itertools import chain, groupby
from pathlib import Path

RARE_SAMPLES = 2  # 열차 이만큼 이하에서만 나온 ride 구간은 데이터 결함일 수 있어 우회로를 확인한다
PEAK = (7 * 3600, 9 * 3600)  # 배차 간격을 재는 평일 출근 시간대
MAX_RARE_KMH = 120
SAME_STATION_M = 600  # 이름이 같은 노선별 역이 이 거리 안이면 같은 역(환승역)으로 묶는다. 신촌(2호선↔경의선 714m)은 따로다

# 서울 LINE_NUM → (노선 코드, 표시 이름)
# 2호선 성수지선·신정지선은 본선과 직통 열차가 없어 따로 둔다 (갈라지는 역 성수·신도림은 양쪽에 노드)
LINES = {
    "01호선": ("L1", "1호선"), "02호선": ("L2", "2호선"),
    "02호선 성수지선": ("L2_SEONGSU", "2호선 성수지선"), "02호선 신정지선": ("L2_SINJEONG", "2호선 신정지선"),
    **{f"0{i}호선": (f"L{i}", f"{i}호선") for i in range(3, 10)},
    "경의선": ("GYEONGUI_JUNGANG", "경의중앙선"), "수인분당선": ("SUIN_BUNDANG", "수인분당선"),
    "신분당선": ("SHINBUNDANG", "신분당선"), "공항철도": ("AREX", "공항철도"), "경춘선": ("GYEONGCHUN", "경춘선"),
    "경강선": ("GYEONGGANG", "경강선"), "서해선": ("SEOHAE", "서해선"), "인천선": ("INCHEON_1", "인천1호선"),
    "인천2호선": ("INCHEON_2", "인천2호선"), "우이신설경전철": ("UI_SINSEOL", "우이신설선"), "신림선": ("SILLIM", "신림선"),
    "용인경전철": ("EVERLINE", "에버라인"), "의정부경전철": ("UIJEONGBU", "의정부경전철"),
    "김포도시철도": ("GIMPO_GOLD", "김포골드라인"), "GTX-A": ("GTX_A", "GTX-A"),
}
BRANCH = {"211": "02호선 성수지선", "234": "02호선 신정지선"}  # 2호선 번호판(FR_CODE) 211-n·234-n 이 지선 역
# 급행·직통은 정차역만 잇는 별도 노선 '<노선> 급행'으로 둔다. 1호선은 경인·경부 급행의 배차가 달라 KRIC 노선번호로 나눈다
EXPRESS_BY_CODE = {"I1101": "01호선 경인급행", "I4101": "01호선 경부급행"}
EXPRESS = {"04호선": "급행", "09호선": "급행", "경의선": "급행", "경춘선": "급행", "수인분당선": "급행",
           "공항철도": "직통"}
LINES.update({f"{ln} {k}": (LINES[ln][0] + ("_EXPRESS" if k == "급행" else "_DIRECT"), f"{LINES[ln][1]} {k}")
              for ln, k in EXPRESS.items()})
LINES.update({"01호선 경인급행": ("L1_GYEONGIN_EXPRESS", "1호선 경인급행"), "01호선 경부급행": ("L1_GYEONGBU_EXPRESS", "1호선 경부급행")})
# 출근 시간대 시각표가 없는 노선의 배차 간격(초). 경로 계산은 탈 때마다 이 절반을 기다린다고 본다
HEADWAY_FALLBACK = {
    "용인경전철": 240,  # KRIC 운행간격: 오전 자료가 없어 저녁 첨두 17~20시 4분
    # 운영사 역별 시간표(GTX_A_RIDES 출처) 평일 07~09시: 북부 19~20편(약 6분), 남부 7편(약 17분).
    # ponytail: 노선 하나라 다른 노선처럼 편수가 많은 쪽(북부)을 쓴다. 남부 대기가 짧게 잡힌다 — 정확히 하려면 북부·남부를 노선 둘로
    "GTX-A": 370,
}
NO_PEAK_HEADWAY_S = 7200  # 출근 시간대에 열차가 없는 급행 노선: 사실상 쓰지 않게 2시간으로 둔다
SAME_LINE_TRANSFER_S = 30  # ponytail: 같은 노선 일반↔급행, transfer_manual.csv 의 같은 승강장 환승. 짧게 둔다
# KRIC 노선번호 → 서울 LINE_NUM. 수도권 밖 노선(부산·대구 등)은 없다
KRIC_LINE = {
    "I1101": "01호선", "I4101": "01호선", "S1101": "01호선", "I4103": "04호선", "I4106": "03호선",
    "I4108": "경의선", "I41K2": "경춘선", "I41K5": "경강선", "I41WS": "서해선", "I28K1": "수인분당선",
    "I11D1": "신분당선", "I28A1": "공항철도", "L11SL": "신림선", "L11UI": "우이신설경전철",
    "L41E1": "용인경전철", "L41U1": "의정부경전철", "S2801": "인천선", "S2802": "인천2호선",
    **{f"S110{i}": f"0{i}호선" for i in range(2, 10)},
}
# 환승 CSV 노선명 → 서울 LINE_NUM ('N호선'은 '0N호선'으로 바꾼다)
CSV_STATION_LINE = {("수서", "국철"): "수인분당선"}  # 역마다 뜻이 다른 환승 CSV 노선명
JUNCTION_LINE = {"성수": "02호선 성수지선", "신도림": "02호선 신정지선"}  # 환승 CSV의 2호선→2호선 = 본선→지선
CSV_LINE = {"국철": "01호선", "경원선": "01호선", "경의중앙선": "경의선", "김포골드라인": "김포도시철도", "우이신설선": "우이신설경전철"}
# 코레일 역간거리 CSV 선명 → 서울 LINE_NUM. 동해·대경선은 수도권 밖이라 없다
KORAIL_DIST_LINE = {"3호선": "03호선", "4호선": "04호선", "수인분당": "수인분당선", "경춘": "경춘선",
                    "경의중앙": "경의선", "경강": "경강선", "서해선": "서해선"}
# 코레일 줄임 역명 중 앞글자 맞춤으로 안 풀리는 것 ('1지청' = 1호선 지하 청량리, '지하서' = 지하 서울역)
ALIAS = {
    "1지청": "청량리", "지하서": "서울", "4서울": "서울", "1종로": "종로3가", "3종로": "종로3가", "3을지": "을지로3가",
    "4동운": "동대문역사문화공원", "4동대": "동대문", "미아4": "미아사거리", "금호3": "금호", "경광주": "경기광주",
    "신판교": "판교", "신이매": "이매", "도예촌": "신둔도예촌", "세종릉": "세종대왕릉", "디엠시": "디지털미디어시티",
    "항공대": "한국항공대", "신수원": "수원", "신인천": "인천", "신김포": "김포공항", "신소사": "소사", "신신천": "신천",
    "신신현": "신현", "신초지": "초지", "평지제": "평택지제", "과천청": "정부과천청사", "평촌동": "평촌",
    "당고개": "불암산", "로데오": "압구정로데오", "별가람": "별내별가람", "센럴파크": "센트럴파크",
    "부천종": "부천종합운동장", "동두중": "동두천중앙", "쌍용나": "쌍용", "시흥청": "시흥시청",
    "서구청": "서해구청",  # 인천교통공사 2호선 시각표의 옛 역명
}
SAME_STATION_ALIAS = {"이수": "총신대입구", "경전철의정부": "의정부"}  # 이름이 다른 환승역
INCHEON_ADDR_LINE = {"1호선": "인천선", "2호선": "인천2호선", "7호선": "07호선"}
ADDR_ALIAS = {"신길온천": "능길", "서해구청": "서구청"}  # 주소 파일이 다른 역명을 쓰는 역 (신길온천은 개명, 서해구청은 인천교통공사 파일이 옛 이름)
ADDR_MATCH_M = 1500  # KRIC 역사정보에서 이름이 같고 이 거리 안인 행 중 가장 가까운 행의 주소를 쓴다 (인천공항2터미널 1.1km)
# 옛 행정구역(인천 서구 2026-07 검단·서해구로 분구, 화성시 2026-02 4개 구 신설) → 경고만 낸다. 고칠 역은 address_manual.csv 로 덮는다
STALE_ADDR = re.compile(r"인천광역시 서구|화성시 (?!만세구|효행구|병점구|동탄구)")
ROAD = re.compile(r"(로|길)\s*(지하)?\s*\d")  # 도로명 칸에 지번이 든 행을 찾는다
# GTX-A는 KRIC에 없어 운영사 역별 평일 시간표(https://www.gtx-a.com/trainT.do, 2026-12 조회, 분 단위)에서 옮긴 역간 분.
# 앞뒤 역 출발 시각의 차이로, 140편 넘게 같은 값이다. 종착역 도착은 시간표에 없어 반대 방향 값을 쓴다(*).
# 서울역~수서 직결은 2027년 예정이라 북부(운정중앙 9000 ~ 서울역 9005)와 남부(수서 0008 ~ 동탄 0011)가 끊겨 있다
GTX_A_RIDES = {
    ("9000", "9001"): 4, ("9001", "9002"): 5, ("9002", "9004"): 7, ("9004", "9005"): 6,  # 9004→9005*
    ("9005", "9004"): 6, ("9004", "9002"): 6, ("9002", "9001"): 5, ("9001", "9000"): 4,  # 9001→9000*
    ("0008", "0009"): 7, ("0009", "0010"): 7, ("0010", "0011"): 7,  # 0010→0011*
    ("0011", "0010"): 7, ("0010", "0009"): 7, ("0009", "0008"): 7,  # 0009→0008*
}
# 에버라인은 KRIC에 밤 열차 2편의 시각이 있어 그대로 쓴다

TIME = re.compile(r"([0-9A-Za-z]+)\s*[-+]\s*(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?")
SEP = re.compile(r"[+,/]")


def norm(name):
    return re.sub(r"역$", "", re.sub(r"\(.*?\)|[^가-힣0-9A-Za-z]", "", name))


def parse_times(text):
    """'001-5:26:10+002-05:30' → {'001': 19570, '002': 19800}. 00:00 이나 빈 시각은 뺀다."""
    out = {}
    for code, h, m, s in TIME.findall(text):
        t = int(h) * 3600 + int(m) * 60 + int(s or 0)
        if t:
            out[code] = t
    return out


def parse_stops(text):
    """'001-장기역+002-운양역' → [('001', '장기역'), ...]. 코레일 행(역명 하나)은 빈 목록."""
    out = []
    for item in SEP.split(text):
        code, _, name = item.strip().partition("-")
        if name:
            out.append((code.strip(), name.strip()))
    return out


def read_rows(path):
    import openpyxl  # ponytail: xlsx 입력(시각표·역사정보)에만 쓴다

    ws = openpyxl.load_workbook(path, read_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = next(it)
    for row in it:
        # openpyxl 은 셀 안 CR 을 OOXML 이스케이프 '_x000D_' 그대로 준다
        yield {h: ("" if v is None else str(v).replace("_x000D_", "")) for h, v in zip(head, row) if h}


def trips(rows):
    """평일 열차마다 (노선번호, 운행유형, [(정차역명, 도착초, 출발초), ...]). 노선별로 평일 자료의 최신 기준일만 쓴다.

    운행유형은 일반·급행·직통. 통과역은 뺀다 — ride 구간은 다음 정차역까지의 시간만 담는다.
    """
    rows = [r for r in rows if "평일" in r["요일구분"] and r["운행유형"] in ("일반", "급행", "직통")]
    latest = {}
    for r in rows:
        latest[r["노선번호"]] = max(latest.get(r["노선번호"], ""), r["데이터기준일자"])
    cur = None
    for r in rows:
        line = r["노선번호"]
        if r["데이터기준일자"] != latest[line] or not re.search(r"\d:\d\d", r["정가장출발시각"] + r["정거장도착시각"]):
            continue
        stops = parse_stops(r["운행구간정거장"])
        if stops:  # 한 행 = 열차 하나
            arr, dep = parse_times(r["정거장도착시각"]), parse_times(r["정가장출발시각"])
            if arr and any(c not in arr for c, _ in stops[1:]):
                # 서울교통공사 1호선 동인천 급행: '일반'으로 적혀 있지만 통과역이 목록 앞에 뒤섞여 도착 00:00 으로 들어 있다
                continue
            seq = [(n, arr.get(c) or dep[c], dep.get(c) or arr[c]) for c, n in stops if c in arr or c in dep]
            last = stops[-1][1]
            if len(seq) >= 2 and seq[-1][0] != last:
                # ponytail: 출발시각만 적는 기관(의정부 등)은 종점 시각이 비어 있다 → 직전 역간 시간으로 채운다
                t = seq[-1][2] + (seq[-1][1] - seq[-2][2])
                seq.append((last, t, t))
            yield line, r["운행유형"], seq
            continue
        # 코레일: 정차역마다 한 행. 같은 열차의 행은 붙어 있다
        key = (line, r["운행유형"], r["열차번호"], r["운행구간기점명"], r["운행구간종점명"])
        a = parse_times("x-" + r["정거장도착시각"]).get("x")
        d = parse_times("x-" + r["정가장출발시각"]).get("x")
        if not (cur and cur[0] == key):
            if cur:
                yield korail_trip(*cur)
            cur = (key, [])
        if a or d:
            cur[1].append((r["운행구간정거장"].strip(), a or d, d or a))
    if cur:
        yield korail_trip(*cur)


def korail_trip(key, seq):
    line, kind = key[:2]
    if kind != "일반":  # 코레일 급행 행에는 통과역도 도착 = 출발로 들어 있다
        seq = [s for j, s in enumerate(seq) if j in (0, len(seq) - 1) or s[1] != s[2]]
    return line, kind, seq


def incheon2_trips(paths):
    """인천교통공사 2호선 평일 상·하선 열차운행시각표 CSV(CP949, 한 행 = 열차 하나, 역마다 시각 칸) → trips() 와 같은 꼴."""
    for path in paths:
        with open(path, encoding="cp949") as f:
            for r in csv.DictReader(f):
                seq = [(name, t, t) for name, v in list(r.items())[3:] if (t := parse_times("x-" + v).get("x"))]
                yield "S2802", "일반", seq


def resolve(names, name):
    """names: {정규화 역명: 노드 번호}. 정확히 → 별칭 → 앞 숫자를 뗀 앞글자 맞춤(하나만 맞을 때)."""
    k = norm(name)
    k2 = ALIAS.get(k, k)
    for key in (k, k2, k2.lstrip("0123456789")):
        if key in names:
            return names[key]
    k = k2.lstrip("0123456789")
    hits = [v for n, v in names.items() if n.startswith(k)]
    return hits[0] if len(hits) == 1 else None


def meters(a, b):
    """두 (위도, 경도) 사이 거리. 수도권 범위라 평면 근사로 충분하다."""
    dy = (a[0] - b[0]) * 111_000
    dx = (a[1] - b[1]) * 111_000 * math.cos(math.radians(a[0]))
    return math.hypot(dx, dy)


def nodes(line_json, master_json):
    """노선별 역 목록에 좌표를 붙인다. 역사마스터에 코드가 없으면 같은 이름 역의 좌표를 쓴다(환승역)."""
    rows = json.load(open(line_json))["DATA"]
    master = json.load(open(master_json))["DATA"]
    by_cd = {m["bldn_id"]: m for m in master}
    by_name = defaultdict(list)
    for m in master:
        by_name[norm(m["bldn_nm"])].append(m)
    out = []
    for r in rows:
        m = by_cd.get(r["station_cd"]) or next(iter(by_name[norm(r["station_nm"])]), None)
        if not m:
            raise SystemExit(f"좌표 없음: {r}")
        fr, _, sub = r["fr_code"].partition("-")
        branch = BRANCH.get(fr) if r["line_num"] == "02호선" else None
        n = {"cd": r["station_cd"], "code": r["station_cd"], "line":branch if branch and sub else r["line_num"], "fr": r["fr_code"],
             "name": r["station_nm"], "lat": float(m["lat"]), "lng": float(m["lot"])}
        out.append(n)
        if branch and not sub:  # 지선이 갈라지는 역(성수·신도림): 지선 쪽 노드도 둔다
            out.append({**n, "line": branch, "cd": n["cd"] + "-" + branch})
    return sorted(out, key=lambda n: (list(LINES).index(n["line"]), n["fr"]))


def line_names(nd):
    """{KRIC·CSV 노선(LINE_NUM): {정규화 역명: 노드}}. 지선·급행 노드는 본 노선 이름표에 넣되 같은 이름은 본선이 이긴다."""
    names = defaultdict(dict)
    for i, n in enumerate(nd):
        names[n["line"].split(" ")[0]].setdefault(norm(n["name"]), i)
    return names


def group_stations(nd):
    """노선별 역을 물리적 역으로 묶는다: 정규화 이름이 같고 SAME_STATION_M 안. 노드마다 'station' 번호를 붙이고 역 목록을 돌려준다."""
    stations = []
    for n in nd:
        key = SAME_STATION_ALIAS.get(norm(n["name"]), norm(n["name"]))
        for i, s in enumerate(stations):
            if s["key"] == key and meters((s["lat"], s["lng"]), (n["lat"], n["lng"])) <= SAME_STATION_M:
                n["station"] = i
                s["names"].append(n["name"])
                break
        else:
            n["station"] = len(stations)
            stations.append({"key": key, "names": [n["name"]], "lat": n["lat"], "lng": n["lng"]})
    for s in stations:
        s["name"] = Counter(s["names"]).most_common(1)[0][0]  # 서울/서울역 → 서울역
    return stations


def add_bjd(stations, shp_dir):
    """역 좌표가 든 법정동 경계를 찾아 10자리 법정동 코드(EMD_CD 8자리 + '00')를 붙인다.

    경계 밖(강 위 좌표 등)이면 가장 가까운 경계를 쓴다. 200m 넘게 떨어지면 좌표가 잘못된 것이라 멈춘다.
    """
    import shapefile
    from pyproj import Transformer
    from shapely.geometry import Point, shape
    from shapely.strtree import STRtree

    polys, codes = [], []
    for path in sorted(Path(shp_dir).rglob("*.shp")):
        for sr in shapefile.Reader(str(path)).iterShapeRecords():
            polys.append(shape(sr.shape.__geo_interface__))
            codes.append(sr.record["EMD_CD"] + "00")
    tree = STRtree(polys)
    to_tm = Transformer.from_crs(4326, 5186, always_xy=True)  # 경계 파일 좌표계: GRS80 TM 중부
    for s in stations:
        pt = Point(to_tm.transform(s["lng"], s["lat"]))
        hits = tree.query(pt, predicate="intersects")
        i = hits[0] if len(hits) else tree.nearest(pt)
        if polys[i].distance(pt) > 200:
            raise SystemExit(f"법정동 경계 밖: {s}")
        s["bjd_code"] = codes[i]


def add_address(stations, nd, data):
    """역마다 도로명주소를 붙인다. 우선순위:
    1. address_manual.csv, 2. incheon_addr.csv — 노선별 역(노선 순서)의 (노선, 역명)으로 처음 찾은 값
    3. kric_station.xlsx — 이름이 같고 ADDR_MATCH_M 안인 행 중 역 좌표에 가장 가까운 행 (환승역은 노선마다 주소가 다르다)
    주소가 없는 역이 있으면 멈춘다. 옛 행정구역이나 지번으로 보이는 주소는 경고만 출력한다.
    """
    found = {}
    with open(Path(__file__).with_name("address_manual.csv")) as f:
        rows = [(r["line"], r["station"], r["road_address"]) for r in csv.DictReader(f)]
    with open(data / "incheon_addr.csv", encoding="cp949") as f:
        rows += [(INCHEON_ADDR_LINE[r["호선"]], r["역명"], r["주소"]) for r in csv.DictReader(f)]
    for ln, name, addr in rows:
        found.setdefault((ln, norm(name)), " ".join(addr.split()))
    kric = defaultdict(list)
    for r in read_rows(data / "kric_station.xlsx"):
        if r["역사도로명주소"].strip():
            kric[norm(r["역사명"])].append(((float(r["역위도"]), float(r["역경도"])), " ".join(r["역사도로명주소"].split())))
    for n in nd:
        s, k = stations[n["station"]], norm(n["name"])
        s["road_address"] = s.get("road_address") or found.get((n["line"].split(" ")[0], ADDR_ALIAS.get(k, k)))
    for s in stations:
        near = [(meters((s["lat"], s["lng"]), p), a) for p, a in kric[ADDR_ALIAS.get(norm(s["name"]), norm(s["name"]))]]
        near = [x for x in near if x[0] <= ADDR_MATCH_M]
        s["road_address"] = s["road_address"] or (min(near)[1] if near else None)
    missing = [s["name"] for s in stations if not s["road_address"]]
    if missing:
        raise SystemExit(f"도로명주소 없음: {missing}")
    for s in stations:
        if STALE_ADDR.search(s["road_address"]) or not ROAD.search(s["road_address"]):
            print(f"주소 확인: {s['name']} {s['road_address']}", file=sys.stderr)


def ride_edges(trip_iter, nd):
    """다음 정차역까지의 운행시간(그 역 정차 포함) 중앙값과 노선별 출근 시간대 배차 간격.

    급행·직통 열차는 '<노선> 급행' 노선의 정차역 노드(없으면 만들어 nd 에 붙인다)끼리 잇는다.
    돌려주는 값: ({(출발, 도착): 초}, {노선: 배차 초}, 미매칭 역명)
    """
    names = line_names(nd)
    by_cd = {n["cd"]: i for i, n in enumerate(nd)}
    at = {(n["line"], n["station"]): i for i, n in enumerate(nd)}
    express = {}

    def node(line, i):
        if line.split(" ")[0] == line:
            return i
        if (line, i) not in express:
            nd.append({**nd[i], "line": line, "cd": f"{nd[i]['cd']} {line}", "of": i})
            express[(line, i)] = len(nd) - 1
        return express[(line, i)]

    samples, peak, unmatched = defaultdict(list), defaultdict(set), Counter()
    for code, kind, seq in trip_iter:
        ln = "김포도시철도" if code.startswith("L41G") else KRIC_LINE.get(code)
        line = ln if kind == "일반" else EXPRESS_BY_CODE.get(code) or f"{ln} {kind}"
        if line not in LINES:
            continue
        mapped = []
        for name, a, d in seq:
            i = resolve(names[ln], name)
            if i is None:
                unmatched[(ln, name)] += 1
            else:
                mapped.append((node(line, i), a, d))
        for (u, _, du), (v, av, dv) in zip(mapped, mapped[1:]):
            lu, lv = nd[u]["line"], nd[v]["line"]
            if lu != lv:  # 지선이 갈라지는 역(성수·신도림): 상대 노선 쪽 노드로 바꾼다
                if (lv, nd[u]["station"]) in at:
                    u = at[(lv, nd[u]["station"])]
                else:
                    v = at.get((lu, nd[v]["station"]), v)
            if u != v and du < av:
                samples[(u, v)].append(dv - du)
                if PEAK[0] <= du < PEAK[1]:
                    peak[(u, v)].add(du)  # 같은 열차가 두 기관 자료에 겹쳐도 한 번만 센다
    for (a, b), minutes in GTX_A_RIDES.items():
        samples[(by_cd[a], by_cd[b])] = [minutes * 60]
    rides = {k: max(1, round(statistics.median(v))) for k, v in samples.items()}
    rare = {k for k, v in samples.items() if len(v) <= RARE_SAMPLES}
    pos = [(n["lat"], n["lng"]) for n in nd]
    # 드문 구간 중 직선거리로 MAX_RARE_KMH 를 넘는 것은 시각이 틀린 행이다 (인천1호선 인천시청 → 송도달빛축제공원 3분)
    rides = {k: v for k, v in rides.items() if k not in rare or meters(pos[k[0]], pos[k[1]]) / v * 3.6 <= MAX_RARE_KMH}
    rides = drop_shortcuts(rides, rare, pos)
    # 노선 배차 = 구간별 출근 시간대 배차의 중앙값. 하루 편수로 가중해 드물게 다니는 갈래·정차 패턴에 끌려가지 않게 한다
    per_line = defaultdict(list)
    for k in rides:
        if peak[k]:
            per_line[nd[k[0]]["line"]] += [(PEAK[1] - PEAK[0]) / len(peak[k])] * len(samples[k])
    headway = {ln: round(statistics.median(v)) for ln, v in per_line.items()}
    return rides, headway, unmatched


def drop_shortcuts(rides, rare, pos):
    """옆 역을 건너뛰는 구간을 뺀다: 표본이 드문 (u, w) 중 그 구간 없이 다른 ride 구간으로 u → w 가 이어지는 것.
    우회로는 w 보다 u 에서 먼 역을 거치지 않아야 한다 (지나쳤다 되돌아오는 길은 우회로가 아니다). pos[노드] = (위도, 경도).

    정거장 하나가 빠진 열차 행 하나(인천1호선 인천시청 → 송도달빛축제공원, 아라 → 검단호수공원 등)에서 생긴다.
    표본이 많은 구간, 단선 구간, 급행이 드물게 서는 역의 구간은 남는다.
    """
    nxt = defaultdict(set)
    for u, v in rides:
        nxt[u].add(v)
    keep = dict(rides)
    for u, w in rare & rides.keys():
        reach = meters(pos[u], pos[w])
        seen, stack = {u}, [u]
        while stack and w not in seen:
            x = stack.pop()
            for y in nxt[x]:
                if (x, y) != (u, w) and y not in seen and (y == w or meters(pos[u], pos[y]) < reach):
                    seen.add(y)
                    stack.append(y)
        if w in seen:
            del keep[(u, w)]
    return keep


def ride_distances(rides, nd, seoul_rows, korail_rows):
    """ride 구간의 역간거리(m). {(출발, 도착): m}. 파일의 연속한 두 역이 ride 구간으로 이어질 때만 양방향에 쓴다.

    서울 파일은 각 행에 앞 역부터의 거리가 적혀 있다. 코레일 파일은 대체로 다음 역까지지만 1호선 남영~동인천 등은
    앞 역부터라, 두 값 중 두 역 좌표의 직선거리에 가까운 쪽을 쓴다. 고른 값이 직선거리의 0.8배 미만이면 비운다.
    코레일 파일은 갈라지는 역(구로·금천구청·병점·상봉)에도 거리가 하나뿐이라 그 역에서 나가는 구간은 비운다.
    9호선·신분당·공항철도·경전철·인천·GTX-A와 급행 구간은 자료가 없어 비운다.
    """
    pairs = []  # [(LINE_NUM, 역명, 다음 역명, [km 후보])]
    for ln, grp in groupby(seoul_rows, key=lambda r: r["호선"]):
        grp = list(grp)
        pairs += [(f"0{ln}호선", a["역명"], b["역명"], [b["역간거리(km)"]]) for a, b in zip(grp, grp[1:])]
    nexts = defaultdict(set)
    for ln, grp in groupby(korail_rows, key=lambda r: r["선명"]):
        ln = "01호선" if ln.startswith("1호선") else KORAIL_DIST_LINE.get(ln)
        if ln:
            grp = list(grp)
            for a, b in zip(grp, grp[1:]):
                nexts[(ln, norm(a["역명"]))].add(norm(b["역명"]))
                pairs.append((ln, a["역명"], b["역명"], [a["역간거리(km)"], b["역간거리(km)"]]))
    names = line_names(nd)
    out = {}
    for ln, a, b, kms in pairs:
        u, v = resolve(names[ln], a), resolve(names[ln], b)
        if u is None or v is None or len(nexts[(ln, norm(a))]) > 1 or ((u, v) not in rides and (v, u) not in rides):
            continue
        straight = meters((nd[u]["lat"], nd[u]["lng"]), (nd[v]["lat"], nd[v]["lng"]))
        m = min((float(k) * 1000 for k in kms if k and float(k) > 0), key=lambda m: abs(m - straight), default=0)
        if m >= 0.8 * straight:
            for k in ((u, v), (v, u)):
                if k in rides:
                    out.setdefault(k, m)
    return out


def csv_line(name):
    m = re.fullmatch(r"(\d)(호선)?", name)
    return f"0{m.group(1)}호선" if m else CSV_LINE.get(name, name)


def transfer_edges(rows, nd, same_platform=(), measured=()):
    """같은 역의 노선별 역끼리 양방향 환승 구간. [(출발, 도착, 초, 거리 또는 None, is_fallback)].

    1. transfer_manual.csv 의 실측 행(measured: (역명, 노선, 노선, 초))에 그 방향이 있으면 그 값을 쓴다. 거리는 환승 CSV 원본 행의 것.
       반대 방향 행만 있으면 그 값을 쓰고 is_fallback — 원본 행이 있어도 쌍의 두 방향 시간을 같게 한다.
    2. 그 방향이 환승 CSV에 있으면 그대로 쓴다.
    3. 없으면 반대 방향의 CSV 원본 값을 쓴다 (양방향이 다 있는 37쌍은 값이 모두 같다).
    4. 같은 승강장 환승 (same_platform: (역명, 노선, 노선)) 이면 SAME_LINE_TRANSFER_S.
       ponytail: 그래프에 방향이 없어 같은 방향끼리만 같은 승강장인 역도 양방향 다 짧게 잡힌다
    5. 같은 역의 CSV 원본 행 중 가장 오래 걸리는 행(같으면 더 먼 행)의 시간·거리를 함께 쓴다.
    6. 그 역에 원본 행이 하나도 없으면 CSV 전체에서 같은 기준으로 고른 행을 쓴다.
    3~6은 is_fallback. 보완한 행은 다음 보완의 기준으로 쓰지 않는다.
    급행 노드는 같은 노선 일반 노드의 값을 그대로 물려받는다. 같은 노선 일반↔급행은 SAME_LINE_TRANSFER_S (is_fallback).
    """
    at = {(n["line"], n["station"]): i for i, n in enumerate(nd) if "of" not in n}
    by_name = defaultdict(set)
    for n in nd:
        by_name[SAME_STATION_ALIAS.get(norm(n["name"]), norm(n["name"]))].add(n["station"])
    given, per_station = {}, defaultdict(list)
    for r in rows:
        m, s = r["환승소요시간"].split(":")
        val = (int(m) * 60 + int(s), float(r["환승거리"]))
        name = SAME_STATION_ALIAS.get(norm(r["환승역명"]), norm(r["환승역명"]))
        fl, tl = csv_line(r["호선"]), CSV_STATION_LINE.get((name, r["환승노선"])) or csv_line(r["환승노선"])
        if fl == tl:
            tl = JUNCTION_LINE.get(name, tl)
        for st in by_name[name]:
            u, v = at.get((fl, st)), at.get((tl, st))
            if u is not None and v is not None and u != v:
                given[(u, v)] = val
                per_station[st].append(val)
    worst_all = max(v for vals in per_station.values() for v in vals)
    manual = {}
    for name, la, lb, sec, dist in measured:
        key = SAME_STATION_ALIAS.get(norm(name), norm(name))
        if key not in by_name:  # 조용히 지나가면 옛 기본값이 남는다
            raise SystemExit(f"transfer_manual.csv 의 실측 행이 그래프에서 역을 찾지 못한다: {(name, la, lb, sec)}")
        for st in by_name[key]:
            manual[(st, la, lb)] = (sec, dist)
    by_station = defaultdict(list)
    for i, n in enumerate(nd):
        by_station[n["station"]].append(i)
    platform = {(name, frozenset((a, b))) for name, a, b in same_platform}
    used, used_manual = set(), set()
    out = []
    for st, members in by_station.items():
        for u in members:
            for v in members:
                bu, bv = nd[u].get("of", u), nd[v].get("of", v)
                if u == v:
                    continue
                key = (st, nd[bu]["line"], nd[bv]["line"])
                rev = (st, nd[bv]["line"], nd[bu]["line"])
                dist = given.get((bu, bv), given.get((bv, bu), (0, None)))[1]
                if bu == bv:
                    out.append((u, v, SAME_LINE_TRANSFER_S, None, True))
                elif key in manual:
                    used_manual.add(key)
                    out.append((u, v, manual[key][0], manual[key][1] or dist, False))
                elif rev in manual:
                    out.append((u, v, manual[rev][0], manual[rev][1] or dist, True))
                elif (bu, bv) in given:
                    out.append((u, v, *given[(bu, bv)], False))
                elif (bv, bu) in given:
                    out.append((u, v, *given[(bv, bu)], True))
                elif (k := (norm(nd[bu]["name"]), frozenset((nd[bu]["line"], nd[bv]["line"])))) in platform:
                    used.add(k)
                    out.append((u, v, SAME_LINE_TRANSFER_S, None, True))
                else:
                    out.append((u, v, *max(per_station[st], default=worst_all), True))
    if platform - used or manual.keys() - used_manual:
        name_of = {n["station"]: n["name"] for n in nd}
        missing = {(name_of[st], la, lb) for st, la, lb in manual.keys() - used_manual}
        raise SystemExit(f"transfer_manual.csv 에서 못 찾은 환승: {(platform - used) | missing}")
    return out


def main(data, out):
    data, out = Path(data), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    nd = nodes(data / "stn_line.json", data / "stn_master.json")
    stations = group_stations(nd)
    add_bjd(stations, data / "bjd")
    add_address(stations, nd, data)
    kric_trips = trips(read_rows(data / "kric_run.xlsx"))
    rides, headway, unmatched = ride_edges(chain(kric_trips, incheon2_trips(sorted(data.glob("incheon2_*.csv")))), nd)
    with open(Path(__file__).with_name("transfer_manual.csv")) as f:
        manual = list(csv.DictReader(f))
    same_platform = [(r["station"], r["line_a"], r["line_b"]) for r in manual if not r["seconds"]]
    measured = [(r["station"], r["line_a"], r["line_b"], int(r["seconds"]), None) for r in manual if r["seconds"]]
    with open(data / "transfer.csv", encoding="cp949") as f:
        transfers = transfer_edges(list(csv.DictReader(f)), nd, same_platform, measured)
    with open(data / "seoul_dist.csv", encoding="cp949") as f, open(data / "korail_dist.csv", encoding="cp949") as g:
        dists = ride_distances(rides, nd, list(csv.DictReader(f)), list(csv.DictReader(g)))

    lines = list(dict.fromkeys(n["line"] for n in nd))
    headway = {ln: headway.get(ln) or HEADWAY_FALLBACK.get(ln, NO_PEAK_HEADWAY_S) for ln in lines}
    write(out / "subway_lines.csv", ["id", "code", "name", "headway_seconds"],
          [(i + 1, *LINES[ln], headway[ln]) for i, ln in enumerate(lines)])
    write(out / "subway_stations.csv", ["id", "name", "lat", "lng", "bjd_code", "road_address"],
          [(i + 1, s["name"], s["lat"], s["lng"], s["bjd_code"], s["road_address"]) for i, s in enumerate(stations)])
    write(out / "subway_station_nodes.csv", ["id", "station_id", "line_id", "station_code"],
          [(i + 1, n["station"] + 1, lines.index(n["line"]) + 1, n["code"]) for i, n in enumerate(nd)])
    edges = [(u, v, "ride", sec, f"{dists[(u, v)]:.2f}" if (u, v) in dists else "", False) for (u, v), sec in sorted(rides.items())]
    edges += [(u, v, "transfer", sec, "" if dist is None else f"{dist:.2f}", fb) for u, v, sec, dist, fb in transfers]
    write(out / "subway_edges.csv", ["id", "from_node_id", "to_node_id", "kind", "duration_seconds", "distance_m", "is_fallback"],
          [(i + 1, u + 1, v + 1, kind, sec, dist, "t" if fb else "f") for i, (u, v, kind, sec, dist, fb) in enumerate(edges)])

    no_ride = [f"{n['name']}/{n['line']}" for i, n in enumerate(nd) if not any(i in k for k in rides)]
    print(f"노선 {len(lines)}, 역 {len(stations)}, 노선별 역 {len(nd)}, ride {len(rides)} "
          f"(거리 {len(dists)}), transfer {len(transfers)} (보완 {sum(t[4] for t in transfers)})", file=sys.stderr)
    print("배차(초): " + ", ".join(f"{LINES[ln][1]} {headway[ln]}" for ln in lines), file=sys.stderr)
    print(f"시각표 역명 미매칭: {sorted(unmatched)}", file=sys.stderr)
    print(f"ride 구간이 없는 노선별 역: {no_ride}", file=sys.stderr)


def write(path, head, rows):
    with open(path, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(head)
        w.writerows(rows)


if __name__ == "__main__":
    main(*sys.argv[1:3])
