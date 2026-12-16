"""accuracy.py 자체 검사 — 파싱·역 조회·JWT·dry-run·결과표를 네트워크 없이 돌린다. 실행: python3 test_accuracy.py"""

import base64
import contextlib
import hashlib
import hmac
import io
import json
import re
import sys
import tempfile
import unittest
from datetime import datetime
from email.message import Message
from pathlib import Path
from unittest import mock
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))  # python3 -m unittest scripts/home/test_accuracy.py 로 돌릴 때도 accuracy 를 찾는다

import accuracy

FAKE_KEY = "0000aaaa1111bbbb2222cccc3333dddd"
FAKE_SECRET = "live-dummy-secret-DO-NOT-PRINT"
API_BASE = "http://127.0.0.1:20010"
# 카카오맵 대중교통 경로 응답 — developers.kakao.com 의 예제 모양. routes 는 시간순이 아니다
KAKAO_FIXTURE = {
    "status": "OK",
    "properties": {"total": 3, "bus": 1, "subway": 1, "busAndSubway": 1, "landingURL": "https://map.kakao.com/link/by/traffic/..."},
    "routes": [
        {
            "properties": {"type": "BUS", "totalDistance": 5013, "totalTime": 2115, "transfers": 0, "fare": {"value": 1350}},
            "steps": [
                {"properties": {"guidance": "마을 76 (판교역동편 > 성남시청전면)", "type": "BUS", "distance": 4127, "time": 1158,
                                "stops": [{"name": "판교역동편"}], "vehicles": [{"name": "76", "type": "마을"}]},
                 "path": {"points": [[127.11316378, 37.3948816], [127.11312974, 37.39488161]]}},
            ],
        },
        {
            "properties": {"type": "SUBWAY", "totalDistance": 14371, "totalTime": 1074, "transfers": 0, "fare": {"value": 2050}},
            "steps": [
                {"properties": {"guidance": "판교역 1번 출구까지 역사 내 이동", "type": "WALKING", "distance": 96, "time": 128}},
                {"properties": {"guidance": "판교역 승강장으로 이동", "type": "SUBWAY", "distance": 96, "time": 84,
                                "vehicles": [{"name": "신분당선", "type": "지하철"}]}},
                {"properties": {"guidance": "강남역 하차", "type": "WALKING", "distance": 80, "time": 60}},
            ],
        },
        {
            "properties": {"type": "BUS_AND_SUBWAY", "totalDistance": 16836, "totalTime": 1826, "transfers": 2, "fare": {"value": 1500}},
            "steps": [
                {"properties": {"type": "WALKING", "distance": 200}},
                {"properties": {"type": "BUS", "distance": 3000, "vehicles": [{"name": "8001", "type": "직행좌석"}]}},
                {"properties": {"type": "SUBWAY", "distance": 12000, "vehicles": [{"name": "2호선", "type": "지하철"}]}},
            ],
        },
    ],
}
# POST /api/home/timetable 응답 — ApiResponse {success, data} 와 전역 SNAKE_CASE 필드
SITE_FIXTURE = {
    "success": True,
    "data": {
        "pins": [{"candidates": [{"station": {"id": 493, "name": "판교", "distance_m": 0}, "minutes": 0, "method": "WALK"}]}],
        "destinations": [{"candidates": [{"station": {"id": 123, "name": "강남", "distance_m": 0}, "minutes": 0, "method": "WALK"}]}],
        "cells": [[{
            "minutes": 25, "subway_minutes": 21, "transfers": 0,
            "legs": [{"line": "신분당선", "from_station": "판교", "to_station": "강남", "stops": 6}],
            "estimated": False,
            "start": {"station": {"id": 493, "name": "판교", "distance_m": 0}, "minutes": 0, "method": "WALK"},
            "end": {"station": {"id": 123, "name": "강남", "distance_m": 0}, "minutes": 0, "method": "WALK"},
        }]],
    },
    "meta": {"requested_at": "2026-12-16T01:02:05Z"},
}
SECRET_LIKE = [
    re.compile(r"\b[0-9a-f]{32}\b"),  # 카카오 REST 키
    re.compile(r"KakaoAK"),
    re.compile(r"Bearer "),
    re.compile(r"[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}"),  # JWT
]


def b64url_decode(part):
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


def jwt_payload(token):
    return json.loads(b64url_decode(token.split(".")[1]))


def route(seconds, transfers=0, fare: int | None = 1400, lines="신분당선"):
    return accuracy.KakaoRoute(seconds, transfers, fare, lines)


def cell(minutes, subway_minutes=None, transfers=0, legs=(), estimated=False, start=(0, "WALK"), end=(0, "WALK")):
    return accuracy.SiteCell(minutes, subway_minutes, transfers, [accuracy.Leg(*leg) for leg in legs], estimated,
                             accuracy.Access("판교", start[0], start[1]), accuracy.Access("강남", end[0], end[1]))


def http_error(code, body):
    return HTTPError("https://example.invalid/", code, "error", Message(), io.BytesIO(json.dumps(body).encode()))


def fastest(root):
    """parse_transit 결과 — 경로가 있어야 한다"""
    best = accuracy.parse_transit(root)
    assert best is not None
    return best


def fake_api(requests, kakao_error=None, site_error=None):
    """urlopen 대신 — 요청을 기록하고 카카오·시간표 픽스처를 돌려준다. 오류를 받으면 쌍마다 새로 만들어 던진다"""
    def urlopen(request, timeout):
        requests.append(request)
        if request.full_url.startswith(accuracy.KAKAO_BASE):
            if kakao_error:
                raise kakao_error()
            return io.BytesIO(json.dumps(KAKAO_FIXTURE).encode())
        if site_error:
            raise site_error()
        return io.BytesIO(json.dumps(SITE_FIXTURE).encode())
    return urlopen


class OfflineTestCase(unittest.TestCase):
    """모든 시험은 네트워크 없이 — 소켓 연결을 막은 채로 시작한다"""

    def setUp(self):
        guard = mock.patch("socket.socket.connect", side_effect=AssertionError("시험에서 네트워크를 부르지 않는다"))
        guard.start()
        self.addCleanup(guard.stop)

    def assertNoSecrets(self, text):
        for pattern in SECRET_LIKE:
            self.assertIsNone(pattern.search(text), f"비밀 값처럼 보이는 문자열이 출력됐다: {pattern.pattern[:30]}")
        self.assertNotIn(FAKE_SECRET, text)


class KakaoParseTest(OfflineTestCase):
    def test_시간순이_아닌_경로_중_가장_빠른_것을_고른다(self):
        best = accuracy.parse_transit(KAKAO_FIXTURE)
        self.assertEqual((best.seconds, best.transfers, best.fare), (1074, 0, 2050))
        self.assertAlmostEqual(best.minutes, 17.9)
        self.assertEqual(best.lines, "신분당선")

    def test_환승_필드가_없으면_탄_구간_수_마이너스_1(self):
        steps = [{"properties": {"type": "WALKING"}}, {"properties": {"type": "SUBWAY", "vehicles": [{"name": "2호선"}]}},
                 {"properties": {"type": "WALKING"}}, {"properties": {"type": "BUS", "vehicles": [{"name": "740"}]}},
                 {"properties": {"type": "BUS", "vehicles": [{"name": "740"}]}}]
        best = accuracy.parse_transit({"routes": [{"properties": {"totalTime": 2400, "type": "BUS_AND_SUBWAY"}, "steps": steps}]})
        self.assertEqual((best.transfers, best.lines, best.fare), (2, "2호선 → 740", None))  # 같은 버스 연속은 하나, 요금 없음

    def test_환승은_0_아래로_내려가지_않는다(self):
        one_ride = {"routes": [{"properties": {"totalTime": 600}, "steps": [{"properties": {"type": "SUBWAY"}}]}]}
        self.assertEqual(accuracy.parse_transit(one_ride).transfers, 0)
        walk_only = {"routes": [{"properties": {"totalTime": 600}, "steps": [{"properties": {"type": "WALKING"}}]}]}
        self.assertEqual(accuracy.parse_transit(walk_only).transfers, 0)

    def test_summary_sections_모양도_읽는다(self):
        root = {"routes": [{"summary": {"totalTime": 1074, "fare": {"regular": {"total": 1400}}},
                            "sections": [{"trafficType": 3}, {"trafficType": 1}, {"trafficType": 3}, {"trafficType": 2}]}]}
        best = accuracy.parse_transit(root)
        self.assertEqual((best.seconds, best.transfers, best.fare), (1074, 1, 1400))

    def test_경로가_없으면_None(self):
        self.assertIsNone(accuracy.parse_transit({"status": "OK", "routes": []}))
        self.assertIsNone(accuracy.parse_transit({"routes": [{"properties": {"type": "BUS", "totalDistance": 1000}}]}))

    def test_응답_모양이_다르면_예외(self):
        for root in ([], None, {"routes": {"a": 1}}):
            with self.assertRaises(ValueError):
                accuracy.parse_transit(root)


class StationTest(OfflineTestCase):
    def test_역_접미사를_떼고_CSV_이름으로_찾는다(self):
        station = accuracy.find_station(accuracy.load_stations(), "판교역")
        self.assertEqual((station.id, station.name, station.lat, station.lng), (493, "판교", 37.394761, 127.112217))

    def test_서울역만_접미사가_붙은_채_저장돼_있다(self):
        station = accuracy.find_station(accuracy.load_stations(), "서울역")
        self.assertEqual((station.id, station.name), (37, "서울역"))

    def test_없는_역은_바로_끝낸다(self):
        with self.assertRaises(SystemExit) as raised:
            accuracy.find_station(accuracy.load_stations(), "판교아파트역")
        self.assertIn("판교아파트역", str(raised.exception))

    def test_같은_이름이_두_행이면_끝낸다(self):  # 신촌(2호선·경의선 714m)·양평(5호선·경의선)은 다른 역이다
        with self.assertRaises(SystemExit) as raised:
            accuracy.find_station(accuracy.load_stations(), "신촌역")
        self.assertIn("2행", str(raised.exception))


class PairsTest(OfflineTestCase):
    def test_기본_15쌍은_이슈_순서대로다(self):
        self.assertEqual(accuracy.PAIRS, [
            ("판교역", "강남역"), ("부평역", "강남역"), ("동천역", "강남역"), ("서초역", "판교역"), ("수서역", "동탄역"),
            ("시청역", "강남역"), ("건대입구역", "신림역"), ("노량진역", "판교역"), ("구로디지털단지역", "왕십리역"),
            ("광화문역", "기흥역"), ("김포공항역", "서울역"), ("강남역", "판교역"), ("신림역", "건대입구역"),
            ("왕십리역", "부평역"), ("동탄역", "수서역"),
        ])
        self.assertEqual(len(set(accuracy.PAIRS)), 15)

    def test_모든_역이_CSV_에_있다(self):
        stations = accuracy.load_stations()
        for origin, destination in accuracy.PAIRS:
            self.assertEqual(accuracy.find_station(stations, origin).name, origin[:-1] if origin != "서울역" else "서울역")
            accuracy.find_station(stations, destination)

    def test_pairs_옵션_파싱(self):
        self.assertEqual(accuracy.parse_pairs("판교역,강남역; 수서역,동탄역;"), [("판교역", "강남역"), ("수서역", "동탄역")])
        self.assertEqual(accuracy.parse_pairs("판교,강남"), [("판교", "강남")])  # '역' 없이 써도 찾는다
        for bad in ("판교역", "판교역;강남역", "a,b,c", "a,,b", "a,b,", "", " ; "):
            with self.assertRaises(SystemExit, msg=bad):
                accuracy.parse_pairs(bad)


class DryRunTest(OfflineTestCase):
    def run_dry(self, argv):
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.object(accuracy, "read_env", side_effect=AssertionError("dry-run 은 env 를 읽지 않는다")), \
                mock.patch.object(accuracy, "super_jwt", side_effect=AssertionError("dry-run 은 토큰을 만들지 않는다")), \
                mock.patch.object(accuracy, "urlopen", side_effect=AssertionError("dry-run 은 아무것도 부르지 않는다")), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = accuracy.main(argv)
        return code, out.getvalue(), err.getvalue()

    def test_기본_실행은_쌍과_호출_수만_출력한다(self):
        with tempfile.TemporaryDirectory() as tmp:
            env_file = Path(tmp) / "backend.env"  # 운영 .env 경로 대신 — 읽으면 AssertionError
            env_file.write_text(f"KAKAO_REST_API_KEY={FAKE_KEY}\nJWT_SECRET={FAKE_SECRET}\n", encoding="utf-8")
            code, text, _ = self.run_dry(["--env-file", str(env_file), "--api-base", "http://127.0.0.1:9"])
        self.assertEqual(code, 0)
        self.assertIn("dry-run", text)
        for origin, destination in accuracy.PAIRS:
            self.assertIn(f"{origin} → {destination}", text)
        self.assertIn("(판교 37.394761, 127.112217 → 강남 37.49799, 127.027912)", text)
        self.assertRegex(text, r"routing/publictraffic\s+15건")
        self.assertRegex(text, r"routing/walk\s+30건")
        self.assertRegex(text, r"/api/home/timetable\s+15건")
        self.assertRegex(text, r"카카오 합계 45건")
        self.assertNoSecrets(text)

    def test_dry_run_플래그와_pairs_override(self):
        code, text, _ = self.run_dry(["--dry-run", "--pairs", "판교역,강남역;수서역,동탄역"])
        self.assertEqual(code, 0)
        self.assertIn("대상 2쌍", text)
        self.assertNotIn("부평역", text)
        self.assertRegex(text, r"routing/publictraffic\s+2건")
        self.assertRegex(text, r"routing/walk\s+4건")
        self.assertRegex(text, r"카카오 합계 6건")

    def test_없는_역이_있는_쌍은_부르기_전에_끝낸다(self):
        with self.assertRaises(SystemExit):
            self.run_dry(["--pairs", "판교역,없는역"])

    def test_out_은_live_없이는_쓰지_않는다(self):
        with tempfile.TemporaryDirectory() as tmp:
            out_file = Path(tmp) / "result.md"
            code, _, err = self.run_dry(["--out", str(out_file)])
            self.assertEqual(code, 0)
            self.assertFalse(out_file.exists())
            self.assertIn("--out 은 --live 와 함께", err)


class ReportTest(OfflineTestCase):
    ROWS = [
        accuracy.Row("판교역", "강남역", kakao=route(1074, 0, 2050), site=cell(25, 21, 0, [("신분당선", "판교", "강남", 6)])),
        accuracy.Row("서초역", "판교역", kakao=route(510, 0, None, "2호선 → 신분당선"),
                     site=cell(17, legs=[("2호선", "서초", "교대", 1), ("신분당선", "교대", "판교", 5)])),
        accuracy.Row("부평역", "강남역", kakao=route(3600, 1, 1500, "1호선 → 2호선"),
                     site=cell(56, 50, 1, [("1호선", "부평", "시청", 18), ("2호선", "시청", "강남", 9)])),
        accuracy.Row("동천역", "강남역", kakao=route(4800, 2, 1750, "에버라인 → 1호선 → 2호선"),
                     site=cell(70, 66, 2, [("에버라인", "동천", "기흥", 1)], estimated=True)),
        accuracy.Row("수서역", "동탄역", site=cell(20, legs=[("GTX-A", "수서", "동탄", 1)])),  # 카카오 경로 없음
        accuracy.Row("강남역", "판교역", kakao=route(1200, 0, 2050), site_error="HTTP 401 — 토큰이 올바르지 않다"),
        accuracy.Row("시청역", "강남역", kakao_error="HTTP 429 — API limit has been exceeded.",
                     site=cell(15, legs=[("2호선", "시청", "강남", 7)])),
        accuracy.Row("건대입구역", "신림역", kakao=route(1020, 0, None, "2호선"), site=cell(None)),
        accuracy.Row("동탄역", "수서역", kakao=route(756, 2, 1500, "GTX-A"), site=cell(25)),  # 2회+ 에 +12.4
    ]

    def test_표와_오차_통계(self):
        text = accuracy.render_report(self.ROWS, datetime(2026, 12, 16, 10, 30, tzinfo=accuracy.KST), API_BASE)
        lines = text.splitlines()
        self.assertEqual(lines[0], "## #396 시간표 정확도 비교 결과")
        self.assertIn("측정 2026-12-16 10:30 KST · 사이트 `http://127.0.0.1:20010` · 9쌍", lines[2])
        self.assertIn("| 출발 → 도착 | 카카오 분/환승/요금 | 시간표 분 | 차 | 경로 요약 |", lines)
        self.assertIn("|---|---|---|---|---|", lines)
        self.assertIn("| 판교역 → 강남역 | 17.9 / 0 / 2,050 | 25 | +7.1 | 도보 0분 → 신분당선 판교→강남(6정거장) → 도보 0분 · 역→역 21분 / 카카오 신분당선 |", lines)
        self.assertIn("| 서초역 → 판교역 | 8.5 / 0 / — | 17 | +8.5 | 도보 0분 → 2호선 서초→교대(1정거장) → 신분당선 교대→판교(5정거장) → 도보 0분 "
                      "/ 카카오 2호선 → 신분당선 |", lines)
        self.assertIn("| 부평역 → 강남역 | 60.0 / 1 / 1,500 | 56 | -4.0 | 도보 0분 → 1호선 부평→시청(18정거장) → 2호선 시청→강남(9정거장) → 도보 0분 "
                      "· 역→역 50분(1환승) / 카카오 1호선 → 2호선 |", lines)
        self.assertIn("| 동천역 → 강남역 | 80.0 / 2 / 1,750 | 70 | -10.0 | 도보 0분 → 에버라인 동천→기흥(1정거장) → 도보 0분 · 역→역 66분(2환승) "
                      "· 추정 포함 / 카카오 에버라인 → 1호선 → 2호선 |", lines)
        self.assertIn("| 수서역 → 동탄역 | 경로 없음 | 20 | — | 도보 0분 → GTX-A 수서→동탄(1정거장) → 도보 0분 |", lines)
        self.assertIn("| 강남역 → 판교역 | 20.0 / 0 / 2,050 | 실패: HTTP 401 — 토큰이 올바르지 않다 | — | "
                      "시간표 실패: HTTP 401 — 토큰이 올바르지 않다 / 카카오 신분당선 |", lines)
        self.assertIn("| 시청역 → 강남역 | 실패: HTTP 429 — API limit has been exceeded. | 15 | — | "
                      "도보 0분 → 2호선 시청→강남(7정거장) → 도보 0분 |", lines)
        self.assertIn("| 건대입구역 → 신림역 | 17.0 / 0 / — | 이어지지 않음 | — | 지하철로 이어지지 않음 / 카카오 2호선 |", lines)
        # 둘 다 잰 5쌍: 0회 [+7.1, +8.5] · 1회 [-4.0] · 2회+ [-10.0, +12.4]
        self.assertIn("| 0회 | 2 | +7.8 | +7.8 | +7.1 | +8.5 |", lines)
        self.assertIn("| 1회 | 1 | -4.0 | -4.0 | -4.0 | -4.0 |", lines)
        self.assertIn("| 2회+ | 2 | +1.2 | +1.2 | -10.0 | +12.4 |", lines)
        self.assertIn("| 전체 | 5 | +7.1 | +2.8 | -10.0 | +12.4 |", lines)

    def test_잰_쌍이_없으면_대시(self):
        text = accuracy.render_report([accuracy.Row("수서역", "동탄역")], datetime(2026, 12, 16, tzinfo=accuracy.KST), API_BASE)
        self.assertIn("| 수서역 → 동탄역 | 경로 없음 | — | — | — |", text)
        for label in ("0회", "1회", "2회+", "전체"):
            self.assertIn(f"| {label} | 0 | — | — | — | — |", text)

    def test_표_칸의_세로줄은_escape(self):
        self.assertEqual(accuracy._md("a|b\nc"), "a\\|b c")


class JwtTest(OfflineTestCase):
    def test_HS256_5분_슈퍼_모양(self):
        token = accuracy.super_jwt("dummy-secret", now=1_700_000_000)
        header, payload, signature = token.split(".")
        self.assertEqual(json.loads(b64url_decode(header)), {"alg": "HS256", "typ": "JWT"})
        self.assertEqual(jwt_payload(token), {"sub": "home-accuracy", "is_super": True, "iat": 1_700_000_000, "exp": 1_700_000_300})
        self.assertEqual(b64url_decode(signature), hmac.new(b"dummy-secret", f"{header}.{payload}".encode(), hashlib.sha256).digest())
        for part in (header, payload, signature):
            self.assertRegex(part, r"^[A-Za-z0-9_-]+$")  # 패딩 없는 base64url
        self.assertNotIn("dummy-secret", token)

    def test_smoke_sh_의_서명과_글자까지_같다(self):
        iat = 1_700_000_000
        b64 = lambda raw: base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
        h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
        p = b64(json.dumps({"sub": accuracy.JWT_SUB, "is_super": True, "iat": iat, "exp": iat + 300}, separators=(",", ":")).encode())
        smoke = f"{h}.{p}." + b64(hmac.new(FAKE_SECRET.encode(), f"{h}.{p}".encode(), hashlib.sha256).digest())
        self.assertEqual(accuracy.super_jwt(FAKE_SECRET, now=iat), smoke)

    def test_now_를_안_주면_지금(self):
        before = int(datetime.now().timestamp())
        self.assertIn(jwt_payload(accuracy.super_jwt("dummy-secret"))["iat"], (before, before + 1))


class EnvTest(OfflineTestCase):
    def test_따옴표를_떼고_두_값만_돌려준다(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / ".env"
            path.write_text(f"# 주석\nDB_PASSWORD=not-needed\n  KAKAO_REST_API_KEY={FAKE_KEY}  \nJWT_SECRET='{FAKE_SECRET}'\n"
                            "export JWT_SECRET_X=other\n", encoding="utf-8")
            self.assertEqual(accuracy.read_env(path), {"KAKAO_REST_API_KEY": FAKE_KEY, "JWT_SECRET": FAKE_SECRET})

    def test_값이_없으면_이름만_알리고_끝낸다(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / ".env"
            path.write_text(f"KAKAO_REST_API_KEY={FAKE_KEY}\nJWT_SECRET=\n", encoding="utf-8")
            with self.assertRaises(SystemExit) as raised:
                accuracy.read_env(path)
            self.assertIn("JWT_SECRET", str(raised.exception))
            self.assertNotIn(FAKE_KEY, str(raised.exception))
            with self.assertRaises(SystemExit):
                accuracy.read_env(path.with_name("missing.env"))


class SiteParseTest(OfflineTestCase):
    def test_칸_읽기와_경로_요약(self):
        parsed = accuracy.parse_site(SITE_FIXTURE)
        self.assertEqual((parsed.minutes, parsed.subway_minutes, parsed.transfers, parsed.estimated), (25, 21, 0, False))
        self.assertEqual(parsed.legs, [accuracy.Leg("신분당선", "판교", "강남", 6)])
        self.assertEqual((parsed.start.station, parsed.start.minutes, parsed.start.method), ("판교", 0, "WALK"))
        self.assertEqual(accuracy.describe_site(parsed), "도보 0분 → 신분당선 판교→강남(6정거장) → 도보 0분 · 역→역 21분")
        self.assertEqual(accuracy.describe_site(cell(30, 22, 1, [("2호선", "강남", "사당", 2)], estimated=True, end=(4, "TRANSIT"))),
                         "도보 0분 → 2호선 강남→사당(2정거장) → 대중교통 4분 · 역→역 22분(1환승) · 추정 포함")
        self.assertEqual(accuracy.describe_site(cell(30, start=(2, "ESTIMATE"))), "추정 2분 → 도보 0분")

    def test_이어지지_않는_칸(self):
        self.assertEqual(accuracy.describe_site(cell(None)), "지하철로 이어지지 않음")

    def test_모양이_다르면_예외(self):
        for root in ({}, {"success": True, "data": {"cells": []}}, {"success": True, "data": {"cells": [[{"minutes": 3}]]}}, None):
            with self.assertRaises(ValueError):
                accuracy.parse_site(root)
        with self.assertRaises(ValueError) as raised:
            accuracy.parse_site({"success": False, "error": {"code": "UNAUTHORIZED", "message": "인증 실패"}})
        self.assertIn("인증 실패", str(raised.exception))


class MeasureTest(OfflineTestCase):
    ENV = {"KAKAO_REST_API_KEY": FAKE_KEY, "JWT_SECRET": FAKE_SECRET}

    def measure(self, pairs, **fake):
        requests, err = [], io.StringIO()
        with mock.patch.object(accuracy, "urlopen", fake_api(requests, **fake)), \
                mock.patch.object(accuracy, "super_jwt", wraps=accuracy.super_jwt) as mint, contextlib.redirect_stderr(err):
            rows = accuracy.measure(pairs, accuracy.load_stations(), API_BASE + "/", self.ENV)
        self.mint = mint
        return rows, requests, err.getvalue()

    def test_요청_모양과_헤더(self):
        rows, requests, progress = self.measure(accuracy.PAIRS)
        mint = self.mint
        kakao = [r for r in requests if r.full_url.startswith(accuracy.KAKAO_BASE)]
        site = [r for r in requests if not r.full_url.startswith(accuracy.KAKAO_BASE)]
        self.assertEqual((len(kakao), len(site)), (15, 15))  # 도보 30건은 시간표 API 안에서 나간다
        # 카카오: 백엔드 KakaoTransitClient 와 같은 여섯 파라미터, 경도가 x
        first = kakao[0]
        self.assertEqual(first.full_url.split("?")[0], "https://dapi.kakao.com/v2/routing/publictraffic")
        self.assertEqual(parse_qs(urlparse(first.full_url).query), {
            "start_x": ["127.112217"], "start_y": ["37.394761"], "end_x": ["127.027912"], "end_y": ["37.49799"],
            "input_coord": ["WGS84"], "output_coord": ["WGS84"]})
        self.assertEqual(first.get_header("Authorization"), f"KakaoAK {FAKE_KEY}")
        self.assertEqual(first.get_method(), "GET")
        # 사이트: 경로 끝 slash 가 없어야 하고, 본문은 핀·목적지 한 개씩
        self.assertEqual(site[0].full_url, "http://127.0.0.1:20010/api/home/timetable")
        self.assertEqual(site[0].get_method(), "POST")
        self.assertEqual(site[0].get_header("Content-type"), "application/json")
        self.assertEqual(json.loads(site[0].data), {
            "pins": [{"name": "판교역", "lat": 37.394761, "lng": 127.112217}],
            "destinations": [{"name": "강남역", "lat": 37.49799, "lng": 127.027912}]})
        # 슈퍼 JWT: 5분, is_super, 쌍마다 새로 만든다 (같은 초면 글자가 같을 수 있어 호출 수로 센다)
        tokens = [r.get_header("Authorization") for r in site]
        self.assertTrue(all(token.startswith("Bearer ") for token in tokens))
        for token in tokens:
            payload = jwt_payload(token)
            self.assertIs(payload["is_super"], True)
            self.assertEqual(payload["exp"] - payload["iat"], 300)
        self.assertEqual(mint.call_count, 15)
        # 결과와 진행 출력에 비밀 값이 없다
        self.assertTrue(all(row.kakao is not None and row.site is not None and not row.kakao_error and not row.site_error for row in rows))
        first = rows[0]
        assert first.kakao is not None and first.site is not None
        diff = first.diff
        assert diff is not None
        self.assertEqual((first.kakao.seconds, first.site.minutes, round(diff, 1)), (1074, 25, 7.1))
        self.assertIn("[1/15] 판교역 → 강남역: 카카오 17.9 / 0 / 2,050 | 시간표 25", progress)
        report = accuracy.render_report(rows, datetime(2026, 12, 16, tzinfo=accuracy.KST), API_BASE)
        self.assertIn("| 동탄역 → 수서역 | 17.9 / 0 / 2,050 | 25 | +7.1 |", report)
        for text in (report, progress):
            self.assertNoSecrets(text)
            self.assertNotIn(tokens[0], text)

    def test_카카오가_막히면_남은_쌍은_더_부르지_않는다(self):
        reason = "HTTP 429 — API limit has been exceeded."
        rows, requests, _ = self.measure(accuracy.PAIRS[:3], kakao_error=lambda: http_error(429, {"message": "API limit has been exceeded."}))
        self.assertEqual(len(requests), 2)  # 첫 쌍의 카카오 1건·시간표 1건만 — 비교가 안 되는데 쿼터만 쓰지 않는다
        self.assertEqual(rows[0].kakao_error, reason)
        first_site = rows[0].site
        assert first_site is not None
        self.assertEqual(first_site.minutes, 25)
        for row in rows[1:]:
            self.assertEqual((row.kakao_error, row.site_error), (f"부르지 않음 — 앞 쌍에서 {reason}",) * 2)

    def test_사이트_응답이_없으면_남은_쌍은_더_부르지_않는다(self):
        reason = "요청 실패(ConnectionRefusedError)"
        rows, requests, _ = self.measure(accuracy.PAIRS[:3], site_error=lambda: URLError(ConnectionRefusedError(111, "Connection refused")))
        self.assertEqual(len(requests), 2)
        first_kakao = rows[0].kakao
        assert first_kakao is not None
        self.assertEqual((first_kakao.seconds, rows[0].site_error), (1074, reason))
        for row in rows[1:]:
            self.assertEqual((row.kakao_error, row.site_error), (f"부르지 않음 — 앞 쌍에서 {reason}",) * 2)

    def test_응답_없음과_5xx는_장애로_보고_4xx는_계속한다(self):
        for error, expected in ((lambda: http_error(503, {}), "HTTP 503"),
                                (lambda: URLError(ConnectionRefusedError(111, "Connection refused")), "요청 실패(ConnectionRefusedError)")):
            rows, requests, _ = self.measure(accuracy.PAIRS[:2], kakao_error=error)
            self.assertEqual(len([r for r in requests if r.full_url.startswith(accuracy.KAKAO_BASE)]), 1, expected)
            self.assertEqual(rows[0].kakao_error, expected)
            self.assertEqual(rows[1].kakao_error, f"부르지 않음 — 앞 쌍에서 {expected}")
            self.assertTrue(all(row.kakao is None for row in rows))
        rows, requests, _ = self.measure(accuracy.PAIRS[:2], kakao_error=lambda: http_error(401, {"message": "invalid app key"}))
        self.assertEqual(len([r for r in requests if r.full_url.startswith(accuracy.KAKAO_BASE)]), 2)  # 4xx 는 카카오 장애가 아니다
        self.assertEqual([row.kakao_error for row in rows], ["HTTP 401 — invalid app key"] * 2)

    def test_사이트_실패는_쌍마다_적고_계속한다(self):
        rows, requests, progress = self.measure(accuracy.PAIRS[:2], site_error=lambda: http_error(401, {"detail": "토큰이 올바르지 않다"}))
        self.assertEqual(len(requests), 4)
        self.assertTrue(all(row.site is None and row.site_error == "HTTP 401 — 토큰이 올바르지 않다" for row in rows))
        self.assertTrue(all(row.kakao.seconds == 1074 for row in rows))
        self.assertIn("시간표 실패: HTTP 401 — 토큰이 올바르지 않다", progress)

    def test_main_live_성공과_out_파일(self):
        with tempfile.TemporaryDirectory() as tmp:
            env_file, out_file = Path(tmp) / ".env", Path(tmp) / "result.md"
            env_file.write_text(f"KAKAO_REST_API_KEY={FAKE_KEY}\nJWT_SECRET={FAKE_SECRET}\n", encoding="utf-8")
            out, err = io.StringIO(), io.StringIO()
            with mock.patch.object(accuracy, "urlopen", fake_api([])), contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                code = accuracy.main(["--live", "--env-file", str(env_file), "--api-base", API_BASE, "--out", str(out_file),
                                      "--pairs", "판교역,강남역;부평역,강남역"])
            self.assertEqual(code, 0)
            self.assertEqual(out_file.read_text(encoding="utf-8"), out.getvalue())
            self.assertIn("| 부평역 → 강남역 | 17.9 / 0 / 2,050 | 25 | +7.1 |", out.getvalue())
            self.assertIn("2쌍 중 0쌍 실패 → " + str(out_file), err.getvalue())
            for text in (out.getvalue(), err.getvalue(), out_file.read_text(encoding="utf-8")):
                self.assertNoSecrets(text)

    def test_main_live_실패는_1_을_돌려준다(self):
        with tempfile.TemporaryDirectory() as tmp:
            env_file = Path(tmp) / ".env"
            env_file.write_text(f"KAKAO_REST_API_KEY={FAKE_KEY}\nJWT_SECRET={FAKE_SECRET}\n", encoding="utf-8")
            out, err = io.StringIO(), io.StringIO()
            with mock.patch.object(accuracy, "urlopen", fake_api([], kakao_error=lambda: http_error(403, {"message": "forbidden"}))), \
                    contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                code = accuracy.main(["--live", "--env-file", str(env_file), "--pairs", "판교역,강남역"])
            self.assertEqual(code, 1)
            self.assertIn("| 판교역 → 강남역 | 실패: HTTP 403 — forbidden | 25 | — |", out.getvalue())
            self.assertIn("1쌍 중 1쌍 실패", err.getvalue())
            self.assertNoSecrets(out.getvalue() + err.getvalue())

    def test_live_도_env_가_없으면_부르기_전에_끝난다(self):
        with tempfile.TemporaryDirectory() as tmp:
            env_file = Path(tmp) / ".env"
            env_file.write_text(f"KAKAO_REST_API_KEY={FAKE_KEY}\n", encoding="utf-8")
            requests = []
            with mock.patch.object(accuracy, "urlopen", fake_api(requests)), contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(SystemExit) as raised:
                    accuracy.main(["--live", "--env-file", str(env_file)])
            self.assertIn("JWT_SECRET", str(raised.exception))
            self.assertEqual(requests, [])


if __name__ == "__main__":
    unittest.main()
