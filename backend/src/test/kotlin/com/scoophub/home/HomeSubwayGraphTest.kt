package com.scoophub.home

import com.scoophub.home.service.HomeSubwayGraph
import com.scoophub.home.vo.HomeRideLeg
import com.scoophub.home.vo.HomeSubwayEdgeRow
import com.scoophub.home.vo.HomeSubwayNodeRow
import com.scoophub.home.vo.HomeSubwayStationRow
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.simple.JdbcClient

/**
 * 시험용 노선도 — A선(배차 240초): 역1 — 역2 — 역3, B선(배차 600초): 역3 — 역4. 역3에서 A↔B 환승 60초.
 * 역은 위도 37.5 선 위에 경도 0.01도(약 884m)씩, 역4만 역3에서 북쪽으로 0.01도(약 1.1km) 떨어져 있다
 */
object HomeSubwayFixture {
    const val S1 = 9001L
    const val S2 = 9002L
    const val S3 = 9003L
    const val S4 = 9004L

    val stations = listOf(
        HomeSubwayStationRow(S1, "역1", 37.500, 127.000),
        HomeSubwayStationRow(S2, "역2", 37.500, 127.010),
        HomeSubwayStationRow(S3, "역3", 37.500, 127.020),
        HomeSubwayStationRow(S4, "역4", 37.510, 127.020),
    )

    /** 노드 id → (역, 노선 id, 배차) */
    private val nodeLines = listOf(
        Triple(1L, S1, 1L),
        Triple(2L, S2, 1L),
        Triple(3L, S3, 1L),
        Triple(4L, S3, 2L),
        Triple(5L, S4, 2L),
    )
    private val headways = mapOf(1L to 240, 2L to 600)

    val nodes = nodeLines.map { (id, station, line) ->
        HomeSubwayNodeRow(id, station, "TEST_$line", headways.getValue(line))
    }

    val edges = listOf(
        HomeSubwayEdgeRow(1, 2, false, 120),
        HomeSubwayEdgeRow(2, 1, false, 120),
        HomeSubwayEdgeRow(2, 3, false, 120),
        HomeSubwayEdgeRow(3, 2, false, 120),
        HomeSubwayEdgeRow(4, 5, false, 180),
        HomeSubwayEdgeRow(5, 4, false, 180),
        HomeSubwayEdgeRow(3, 4, true, 60),
        HomeSubwayEdgeRow(4, 3, true, 60),
    )

    fun graph() = HomeSubwayGraph(stations, nodes, edges)

    /** V55 테이블에 같은 노선도를 넣는다 — 이미 있으면 그대로 둔다 */
    fun insert(jdbcClient: JdbcClient) {
        headways.forEach { (id, headway) ->
            jdbcClient.sql(
                """
                INSERT INTO subway_lines (id, code, name, headway_seconds) VALUES (:id, :code, :code, :headway)
                ON CONFLICT DO NOTHING
                """,
            ).param("id", id).param("code", "TEST_$id").param("headway", headway).update()
        }
        stations.forEach {
            jdbcClient.sql(
                """
                INSERT INTO subway_stations (id, name, lat, lng, bjd_code, road_address)
                VALUES (:id, :name, :lat, :lng, '', '')
                ON CONFLICT DO NOTHING
                """,
            ).param("id", it.id).param("name", it.name).param("lat", it.lat).param("lng", it.lng).update()
        }
        nodeLines.forEach { (id, station, line) ->
            jdbcClient.sql(
                """
                INSERT INTO subway_station_nodes (id, station_id, line_id, station_code)
                VALUES (:id, :station, :line, :code)
                ON CONFLICT DO NOTHING
                """,
            ).param("id", id).param("station", station).param("line", line).param("code", "T$id").update()
        }
        edges.forEachIndexed { i, edge ->
            jdbcClient.sql(
                """
                INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds)
                VALUES (:id, :from, :to, :kind, :duration)
                ON CONFLICT DO NOTHING
                """,
            )
                .param("id", i + 1L)
                .param("from", edge.fromNodeId)
                .param("to", edge.toNodeId)
                .param("kind", if (edge.transfer) "transfer" else "ride")
                .param("duration", edge.durationSeconds)
                .update()
        }
    }
}

/** 지하철 그래프 — 가까운 역과 최단 경로(배차 절반 대기·환승 횟수). Spring 컨텍스트 없음 */
class HomeSubwayGraphTest {
    private val graph = HomeSubwayFixture.graph()

    @Test
    fun `가까운 역은 직선거리 순으로 고른다`() {
        // when — 역1 바로 남쪽(약 111m)
        val near = graph.nearestStations(37.499, 127.000, 3)

        // then
        assertThat(near.map { it.station.id })
            .containsExactly(HomeSubwayFixture.S1, HomeSubwayFixture.S2, HomeSubwayFixture.S3)
        assertThat(near.first().distanceM).isCloseTo(111.2, within(0.5))
    }

    @Test
    fun `탈 때와 갈아탈 때마다 그 노선 배차의 절반을 기다리고 환승 횟수를 센다`() {
        // when
        val rides = graph.ridesFrom(HomeSubwayFixture.S1)

        // then — 역1→역4: A선 대기 120 + 120 + 120 + 환승 60 + B선 대기 300 + 180 = 900초, 환승 1회
        assertThat(rides[HomeSubwayFixture.S2]).extracting("seconds", "transfers").containsExactly(240, 0)
        assertThat(rides[HomeSubwayFixture.S4]).extracting("seconds", "transfers").containsExactly(900, 1)
        // 출발역 자신은 타지 않는다
        assertThat(rides[HomeSubwayFixture.S1]).extracting("seconds", "transfers").containsExactly(0, 0)
    }

    @Test
    fun `경로는 노선별 구간으로 묶이고 환승역에서 끊긴다`() {
        // when
        val rides = graph.ridesFrom(HomeSubwayFixture.S1)

        // then — 역1 → 역3 A선 2개 역, 역3에서 B선으로 갈아타 역4까지 1개 역
        assertThat(rides[HomeSubwayFixture.S4]!!.legs).containsExactly(
            HomeRideLeg("TEST_1", "역1", "역3", 2),
            HomeRideLeg("TEST_2", "역3", "역4", 1),
        )
        assertThat(rides[HomeSubwayFixture.S1]!!.legs).isEmpty()
    }

    @Test
    fun `환승역에서 출발하면 갈아타지 않고 바로 그 노선을 탄다`() {
        // when — 역3에는 A선·B선 노드가 둘 다 있다
        val rides = graph.ridesFrom(HomeSubwayFixture.S3)

        // then — B선 대기 300 + 180 (A선으로 타서 갈아타는 120 + 60 + 300 + 180 보다 빠르다)
        assertThat(rides[HomeSubwayFixture.S4]).extracting("seconds", "transfers").containsExactly(480, 0)
    }

    @Test
    fun `이어지지 않은 역은 결과에 없다`() {
        // given — 구간이 없는 역5
        val island = HomeSubwayStationRow(9005, "역5", 37.6, 127.1)
        val graph = HomeSubwayGraph(
            HomeSubwayFixture.stations + island,
            HomeSubwayFixture.nodes + HomeSubwayNodeRow(6, island.id, "C선", 300),
            HomeSubwayFixture.edges,
        )

        // when / then
        assertThat(graph.ridesFrom(HomeSubwayFixture.S1)).doesNotContainKey(island.id)
    }

    @Test
    fun `같은 노선 안 갈래끼리는 갈라지는 역에서 갈아탄다`() {
        // given — 5호선(배차 240초): 천호 — 강동 — 길동, 강동 — 둔촌동. 길동 ↔ 둔촌동은 직통이 없다
        val names = listOf("천호", "강동", "길동", "둔촌동")
        val stations = names.mapIndexed { i, name -> HomeSubwayStationRow(100L + i, name, 37.5, 127.0 + i * 0.01) }
        val nodes = stations.mapIndexed { i, station -> HomeSubwayNodeRow(10L + i, station.id, "5호선", 240) }
        val edges = listOf(10L to 11L, 11L to 12L, 11L to 13L).flatMap { (a, b) ->
            listOf(HomeSubwayEdgeRow(a, b, false, 120), HomeSubwayEdgeRow(b, a, false, 120))
        }
        val graph = HomeSubwayGraph(stations, nodes, edges)

        // when / then — 길동 → 둔촌동: 대기 120 + 120 + 강동에서 갈아타 대기 120 + 120, 환승 1회
        assertThat(graph.ridesFrom(102)[103]).extracting("seconds", "transfers").containsExactly(480, 1)
        // 본선에서 갈래로는 그대로 간다: 천호 → 둔촌동
        assertThat(graph.ridesFrom(100)[103]).extracting("seconds", "transfers").containsExactly(360, 0)
        assertThat(graph.ridesFrom(100)[102]).extracting("seconds", "transfers").containsExactly(360, 0)
        // 갈라지는 역에서 타면 어느 갈래든 바로 탄다
        assertThat(graph.ridesFrom(101)[103]).extracting("seconds", "transfers").containsExactly(240, 0)
        assertThat(graph.ridesFrom(103)[101]).extracting("seconds", "transfers").containsExactly(240, 0)
        // 갈래를 잇는 환승은 데이터에 없는 구간이라 기본값으로 보지 않는다
        assertThat(graph.ridesFrom(102)[103]!!.fallbackTransfer).isFalse()
    }

    @Test
    fun `경로가 기본값 환승 구간을 지나면 그 경로임을 표시한다`() {
        // given — 역3 A선 ↔ B선 환승이 기본값(is_fallback)이다
        val graph = HomeSubwayGraph(
            HomeSubwayFixture.stations,
            HomeSubwayFixture.nodes,
            HomeSubwayFixture.edges.map { if (it.transfer) it.copy(isFallback = true) else it },
        )

        // when / then — 역1 → 역4 는 그 환승을 쓰고, 역3에서 B선을 바로 타거나 A선만 타는 경로는 쓰지 않는다
        assertThat(graph.ridesFrom(HomeSubwayFixture.S1)[HomeSubwayFixture.S4]!!.fallbackTransfer).isTrue()
        assertThat(graph.ridesFrom(HomeSubwayFixture.S1)[HomeSubwayFixture.S3]!!.fallbackTransfer).isFalse()
        assertThat(graph.ridesFrom(HomeSubwayFixture.S3)[HomeSubwayFixture.S4]!!.fallbackTransfer).isFalse()
    }

    @Test
    fun `실측 환승과 열차 구간만 쓴 경로는 기본값 표시가 없다`() {
        // when / then — 시험용 노선도의 환승(60초)은 기본값이 아니다
        val rides = graph.ridesFrom(HomeSubwayFixture.S1)
        assertThat(rides[HomeSubwayFixture.S4]!!.fallbackTransfer).isFalse()
        assertThat(rides[HomeSubwayFixture.S2]!!.fallbackTransfer).isFalse()
    }

    @Test
    fun `역만 있고 노드나 구간이 없으면 빈 그래프다`() {
        // 데이터를 넣는 도중에 읽은 그래프를 담아 두지 않게 한다
        assertThat(HomeSubwayGraph(HomeSubwayFixture.stations, HomeSubwayFixture.nodes, emptyList()).isEmpty()).isTrue()
        assertThat(HomeSubwayGraph(HomeSubwayFixture.stations, emptyList(), emptyList()).isEmpty()).isTrue()
        assertThat(graph.isEmpty()).isFalse()
    }

    @Test
    fun `같은 노선 일반에서 급행으로 갈아타면 기다리지만 환승으로 세지 않는다`() {
        // given — 9호선(배차 300초): 역1 — 역2 — 역3, 9호선 급행(배차 600초): 역2 — 역4. 역2에서 일반 ↔ 급행 30초
        val stations = (1..4).map { HomeSubwayStationRow(200L + it, "역$it", 37.5, 127.0 + it * 0.01) }
        val nodes = listOf(
            HomeSubwayNodeRow(21, 201, "9호선", 300),
            HomeSubwayNodeRow(22, 202, "9호선", 300),
            HomeSubwayNodeRow(23, 203, "9호선", 300),
            HomeSubwayNodeRow(32, 202, "9호선 급행", 600),
            HomeSubwayNodeRow(34, 204, "9호선 급행", 600),
        )
        val edges = listOf(21L to 22L, 22L to 23L, 32L to 34L).flatMap { (a, b) ->
            listOf(HomeSubwayEdgeRow(a, b, false, 120), HomeSubwayEdgeRow(b, a, false, 120))
        } + HomeSubwayEdgeRow(22, 32, true, 30) + HomeSubwayEdgeRow(32, 22, true, 30)
        val graph = HomeSubwayGraph(stations, nodes, edges)

        // when / then — 대기 150 + 120 + 30 + 급행 대기 300 + 120 = 720초, 환승 0회
        assertThat(graph.ridesFrom(201)[204]).extracting("seconds", "transfers").containsExactly(720, 0)
    }

    @Test
    fun `시간이 같으면 환승이 적은 경로를 고른다`() {
        // given — A선(배차 0): 역1 — 역2 직행 300초, 또는 역1 — 역3 100초에서 B선(배차 0)으로 갈아타 역3 — 역2 200초
        val stations = (1..3).map { HomeSubwayStationRow(300L + it, "역$it", 37.5, 127.0 + it * 0.01) }
        val nodes = listOf(
            HomeSubwayNodeRow(41, 301, "A선", 0),
            HomeSubwayNodeRow(42, 302, "A선", 0),
            HomeSubwayNodeRow(43, 303, "A선", 0),
            HomeSubwayNodeRow(53, 303, "B선", 0),
            HomeSubwayNodeRow(52, 302, "B선", 0),
        )
        val edges = listOf(
            HomeSubwayEdgeRow(41, 43, false, 100),
            HomeSubwayEdgeRow(43, 53, true, 0),
            HomeSubwayEdgeRow(53, 52, false, 200),
            HomeSubwayEdgeRow(41, 42, false, 300),
        )

        // when / then — 둘 다 300초. 환승 없는 직행을 고른다
        assertThat(
            HomeSubwayGraph(stations, nodes, edges).ridesFrom(301)[302],
        ).extracting("seconds", "transfers").containsExactly(300, 0)
        // 간선 순서를 바꿔도 같다 — 먼저 찾은 경로에 끌리지 않는다
        assertThat(HomeSubwayGraph(stations, nodes, edges.reversed()).ridesFrom(301)[302])
            .extracting("seconds", "transfers").containsExactly(300, 0)
    }
}
