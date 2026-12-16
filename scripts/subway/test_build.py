"""build.py 파싱·역명 매칭·구간 규칙 자체 검사. 실행: python test_build.py"""

import csv
from pathlib import Path

from build import drop_shortcuts, parse_stops, parse_times, resolve, transfer_edges, trips

# 기관마다 다른 시각 표기
assert parse_times("001-5:26:10+002-05:30+003-00:00+004-:") == {"001": 19570, "002": 19800}
assert parse_times("001+06:00+002+06:45") == {"001": 21600, "002": 24300}  # 공항철도
assert parse_times("001-05:00/002-05:01") == {"001": 18000, "002": 18060}  # 의정부
assert parse_stops("3752-온수,3753-까치울") == [("3752", "온수"), ("3753", "까치울")]
assert parse_stops("D19-광교+D18-광교중앙") == [("D19", "광교"), ("D18", "광교중앙")]
assert parse_stops("신판교") == []  # 코레일: 정차역마다 한 행


def row(stops, arr, dep, kind="일반"):
    return {"노선번호": "S1101", "요일구분": "평일", "운행유형": kind, "데이터기준일자": "2025-12-31", "열차번호": "1",
            "운행구간기점명": "", "운행구간종점명": "", "운행구간정거장": stops, "정거장도착시각": arr, "정가장출발시각": dep}


# 정상 행, 통과역이 섞인 급행 행(빼야 함), 급행 유형(운행유형과 함께 나옴), 종점 시각이 빈 행(직전 역간 시간으로 채움)
ok = row("001-용산+002-노량진", "001-00:00+002-08:03", "001-08:00+002-08:04")
garbled = row("001-중동+002-용산+003-노량진", "001-00:00+002-00:00+003-08:15", "001-08:12+002-08:15+003-08:36")
express = row("001-용산+002-노량진", "001-00:00+002-08:03", "001-08:00+002-08:04", kind="급행")
no_end = row("001-발곡+002-회룡+003-범골", "", "001-05:00/002-05:01/003-:")
assert list(trips([ok, garbled, express, no_end])) == [
    ("S1101", "일반", [("용산", 28800, 28800), ("노량진", 28980, 29040)]),
    ("S1101", "급행", [("용산", 28800, 28800), ("노량진", 28980, 29040)]),
    ("S1101", "일반", [("발곡", 18000, 18000), ("회룡", 18060, 18060), ("범골", 18120, 18120)]),
]

# 줄임 역명
names = {"가산디지털단지": "1", "청량리": "2", "동대문": "3", "동대문역사문화공원": "4", "판교": "5"}
assert resolve(names, "가산디") == "1"
assert resolve(names, "1지청") == "2"  # 1호선 지하 청량리
assert resolve(names, "4동대") == "3"
assert resolve(names, "신판교") == "5"
assert resolve(names, "판교역") == "5"
assert resolve(names, "동대") is None  # 두 역에 맞으면 고르지 않는다

# 지름길: 드문 a→c 는 a→b→c 로 이어져 빠진다. 드문 단선 구간 c→d 는 우회로가 없어 남는다
rides = {("a", "b"): 60, ("b", "c"): 60, ("a", "c"): 90, ("c", "d"): 60}
pos = {"a": (37.5, 127.0), "b": (37.5, 127.01), "c": (37.5, 127.02), "d": (37.5, 127.03)}
assert drop_shortcuts(rides, {("a", "c"), ("c", "d")}, pos) == {("a", "b"): 60, ("b", "c"): 60, ("c", "d"): 60}

# 환승: 왕십리(2·5·수인분당·경의중앙)와 CSV 행이 없는 정자(신분당·수인분당)
nd = [{"line": ln, "name": nm, "station": st} for ln, nm, st in [
    ("02호선", "왕십리", 0), ("05호선", "왕십리", 0), ("수인분당선", "왕십리", 0), ("경의선", "왕십리", 0),
    ("신분당선", "정자", 1), ("수인분당선", "정자", 1)]]
csv_rows = [{"호선": h, "환승역명": "왕십리", "환승노선": t, "환승거리": d, "환승소요시간": s} for h, t, d, s in [
    ("2", "5호선", "86", "01:12"), ("5", "수인분당선", "244", "03:23"), ("5", "경의중앙선", "198", "02:45")]]
edges = {(u, v): rest for u, v, *rest in transfer_edges(csv_rows, nd)}
assert edges[(0, 1)] == [72, 86.0, False]  # CSV 그대로
assert edges[(2, 3)] == [203, 244.0, True]  # 수인분당 → 경의중앙: 왕십리에서 가장 오래 걸리는 5호선 → 수인분당선
assert edges[(4, 5)] == [203, 244.0, True]  # 정자: CSV 전체에서 가장 오래 걸리는 행
assert len(edges) == 12 + 2

# 같은 승강장 환승 목록에 있는 쌍만 SAME_LINE_TRANSFER_S. 정자는 목록에 없어 그대로
nd += [{"line": "04호선", "name": "안산", "station": 2}, {"line": "수인분당선", "name": "안산", "station": 2}]
edges = {(u, v): rest for u, v, *rest in transfer_edges(csv_rows, nd, [("안산", "04호선", "수인분당선")])}
assert edges[(6, 7)] == edges[(7, 6)] == [30, None, True]
assert edges[(4, 5)] == [203, 244.0, True]

# 다른 이름의 같은 역: 7호선 쪽 CSV 행은 '이수'로 적혀 있다
nd = [{"line": "04호선", "name": "총신대입구", "station": 0}, {"line": "07호선", "name": "이수", "station": 0}]
csv_rows = [{"호선": "7", "환승역명": "이수", "환승노선": "4호선", "환승거리": "171", "환승소요시간": "02:23"}]
assert {(u, v): rest for u, v, *rest in transfer_edges(csv_rows, nd)}[(1, 0)] == [143, 171.0, False]

# transfer_manual.csv 의 실측 행(seconds): 그 방향은 CSV 원본·보완보다 우선하고 is_fallback 이 아니다.
# 반대 방향 행이 없으면 같은 값을 쓰고 is_fallback. 거리는 원본 행 값을 물려받고 급행 노드도 같은 값을 쓴다
nd = [{"line": ln, "name": "왕십리", "station": 0} for ln in ("02호선", "05호선", "수인분당선")]
nd += [{"line": "수인분당선 급행", "name": "왕십리", "station": 0, "of": 2},
       {"line": "신분당선", "name": "정자", "station": 1}, {"line": "수인분당선", "name": "정자", "station": 1}]
csv_rows = [{"호선": h, "환승역명": "왕십리", "환승노선": t, "환승거리": d, "환승소요시간": s} for h, t, d, s in [("2", "5호선", "86", "01:12"), ("5", "수인분당선", "244", "03:23")]]
measured = [("왕십리", "02호선", "수인분당선", 229, None), ("정자", "신분당선", "수인분당선", 163, None), ("왕십리", "05호선", "02호선", 300, None)]
edges = {(u, v): rest for u, v, *rest in transfer_edges(csv_rows, nd, (), measured)}
assert edges[(0, 2)] == [229, None, False]  # 원본에 없던 왕십리 2호선 → 수인분당선
assert edges[(2, 0)] == [229, None, True]  # 반대 방향 행이 없다: 같은 값, is_fallback
assert edges[(0, 3)] == [229, None, False] and edges[(3, 0)] == [229, None, True]  # 급행 노드는 일반 노드 값을 물려받는다
assert edges[(1, 0)] == [300, 86.0, False]  # 원본 반대 방향(72초)이 있어도 실측 행이 이긴다. 거리는 원본 값
assert edges[(0, 1)] == [300, 86.0, True]  # 쌍의 다른 방향도 실측 값으로 맞춘다 (원본 직행 72초보다 앞선다)
assert edges[(1, 2)] == [203, 244.0, False] and edges[(2, 1)] == [203, 244.0, True]  # 실측 행이 없는 쌍은 그대로
assert edges[(4, 5)] == [163, None, False] and edges[(5, 4)] == [163, None, True]  # 정자: 보완 대신 실측
try:
    transfer_edges(csv_rows, nd, (), measured + [("왕십리", "04호선", "02호선", 100, None)])
    raise AssertionError("그래프에 없는 노선 조합의 실측 행이면 멈춰야 한다")
except SystemExit as e:
    assert "왕십리" in str(e)
try:
    transfer_edges(csv_rows, nd, (), measured + [("없는역", "02호선", "05호선", 100, None)])
    raise AssertionError("그래프에 없는 역의 실측 행이면 멈춰야 한다 — 조용히 지나가면 옛 기본값이 남는다")
except SystemExit as e:
    assert "없는역" in str(e)

# 환승 구간 중 기본값(is_fallback) 비중. 2026-12-16 운영 데이터는 1,330개 중 1,059개(79.6%)였고 실측 환승 시간 행을
# 넣어 936개(70.4%)가 됐다 (#398). 상한은 그 값보다 여유 있게 두고 비중을 더 내린 뒤 조인다. 장기 목표는 0.5 이하 —
# 나머지 기본값 대부분은 같은 노선 일반↔급행 구간(30초)이라 그것을 어떻게 셀지부터 정해야 한다
MAX_TRANSFER_FALLBACK_RATIO = 0.75
with open(Path(__file__).with_name("data") / "subway_edges.csv") as f:
    is_fallback = [e["is_fallback"] == "t" for e in csv.DictReader(f) if e["kind"] == "transfer"]
ratio = sum(is_fallback) / len(is_fallback)
print(f"환승 구간 {len(is_fallback)}개 중 기본값 {sum(is_fallback)}개 ({ratio:.1%}), 상한 {MAX_TRANSFER_FALLBACK_RATIO:.0%}")
assert ratio <= MAX_TRANSFER_FALLBACK_RATIO, f"환승 기본값 비중 {ratio:.1%}"

print("ok")
