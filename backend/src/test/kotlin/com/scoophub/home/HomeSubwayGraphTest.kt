package com.scoophub.home

import com.scoophub.home.service.HomeSubwayGraph
import com.scoophub.home.vo.HomeSubwayEdgeRow
import com.scoophub.home.vo.HomeSubwayNodeRow
import com.scoophub.home.vo.HomeSubwayRide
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

    val nodes = nodeLines.map { (id, station, line) -> HomeSubwayNodeRow(id, station, headways.getValue(line)) }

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
        assertThat(rides[HomeSubwayFixture.S2]).isEqualTo(HomeSubwayRide(240, 0))
        assertThat(rides[HomeSubwayFixture.S4]).isEqualTo(HomeSubwayRide(900, 1))
        // 출발역 자신은 타지 않는다
        assertThat(rides[HomeSubwayFixture.S1]).isEqualTo(HomeSubwayRide(0, 0))
    }

    @Test
    fun `환승역에서 출발하면 갈아타지 않고 바로 그 노선을 탄다`() {
        // when — 역3에는 A선·B선 노드가 둘 다 있다
        val rides = graph.ridesFrom(HomeSubwayFixture.S3)

        // then — B선 대기 300 + 180 (A선으로 타서 갈아타는 120 + 60 + 300 + 180 보다 빠르다)
        assertThat(rides[HomeSubwayFixture.S4]).isEqualTo(HomeSubwayRide(480, 0))
    }

    @Test
    fun `이어지지 않은 역은 결과에 없다`() {
        // given — 구간이 없는 역5
        val island = HomeSubwayStationRow(9005, "역5", 37.6, 127.1)
        val graph = HomeSubwayGraph(
            HomeSubwayFixture.stations + island,
            HomeSubwayFixture.nodes + HomeSubwayNodeRow(6, island.id, 300),
            HomeSubwayFixture.edges,
        )

        // when / then
        assertThat(graph.ridesFrom(HomeSubwayFixture.S1)).doesNotContainKey(island.id)
    }
}
