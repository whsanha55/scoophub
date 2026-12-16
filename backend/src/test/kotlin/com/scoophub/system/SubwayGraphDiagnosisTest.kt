package com.scoophub.system

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.global.auth.JwtService
import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.system.repository.SubwayGraphQueryRepository
import com.scoophub.system.service.SubwayGraphCheckService
import io.mockk.every
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.tuple
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

/**
 * 지하철 데이터·그래프 점검 — 실제 Postgres(V55 표) 위에서 저장소 SQL 과 점검·알림을 함께 본다.
 * 지하철 표는 다른 시험(사는곳 비교)이 빈 표에 노선도를 넣는다고 가정하므로 앞뒤로 비운다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class)
class SubwayGraphDiagnosisTest @Autowired constructor(
    private val jdbc: JdbcClient,
    private val repository: SubwayGraphQueryRepository,
    private val service: SubwayGraphCheckService,
    private val mockMvc: MockMvc,
    private val jwtService: JwtService,
) {
    @MockkBean
    private lateinit var notifyRouter: NotifyRouter

    private val message = slot<NotifyMessage>()
    private val superBearer = "Bearer ${jwtService.create("admin@test.com", true)}"

    @BeforeEach
    fun setUp() {
        every { notifyRouter.dispatchConfirmed(any(), any(), any(), any()) } returns true
        truncateSubway()
    }

    @AfterEach
    fun tearDown() {
        truncateSubway()
    }

    // ── 저장소 SQL — 고립 노드 ──────────────────────────────────────────

    @Test
    fun `고립 노드 — 출발(from) 으로만 이어진 노선의 마지막 노드는 고립이 아니다`() {
        // given — 1 → 2 → 3 → 4: 노드 4 는 to 에만 보인다
        insertLine()
        insertChain(1..4, forward = true)

        // when / then
        assertThat(repository.stats().isolatedNodes).isZero()
    }

    @Test
    fun `고립 노드 — 도착(to) 으로만 이어진 노선의 마지막 노드는 고립이 아니다`() {
        // given — 4 → 3 → 2 → 1: 노드 1 은 to 에만 보인다
        insertLine()
        insertChain(1..4, forward = false)

        // when / then
        assertThat(repository.stats().isolatedNodes).isZero()
    }

    @Test
    fun `고립 노드 — 어느 방향에도 구간이 없는 노드만 센다`() {
        // given — 이어진 네 노드와 구간 없는 노드 둘(역 5·6)
        insertLine()
        insertChain(1..4, forward = true)
        insertStations(5, 6)
        insertNode(5)
        insertNode(6)

        // when / then
        assertThat(repository.stats().isolatedNodes).isEqualTo(2)

        // given — 노드 5 에서 뻗는 구간 하나(5 → 6)를 넣으면 둘 다 고립에서 빠진다
        insertEdge(90, 5, 6)

        // when / then
        assertThat(repository.stats().isolatedNodes).isZero()
    }

    @Test
    fun `통계 — 열차·환승 구간과 기본값 환승을 따로 센다`() {
        // given
        insertLine()
        insertLine(2)
        insertStations(1, 2)
        insertNode(1, station = 1)
        insertNode(2, station = 2)
        insertNode(3, station = 2, line = 2)
        insertEdge(1, 1, 2, kind = "ride")
        insertEdge(2, 1, 3, kind = "transfer")
        insertEdge(3, 3, 1, kind = "transfer", fallback = true)

        // when
        val stats = repository.stats()

        // then
        assertThat(stats.stations).isEqualTo(2)
        assertThat(stats.stationNodes).isEqualTo(3)
        assertThat(stats.edges).isEqualTo(3)
        assertThat(stats.transferEdges).isEqualTo(2)
        assertThat(stats.fallbackTransferEdges).isEqualTo(1)
        assertThat(stats.isolatedNodes).isZero()
    }

    // ── 점검 ───────────────────────────────────────────────────────────

    @Test
    fun `표가 비어 있으면(새 DB·적재를 빠뜨린 복구) 실패로 나오고 알림에 복구 명령이 있다`() {
        // when
        val report = service.check()

        // then
        assertThat(report.failures.map { it.id }).containsExactly("stations", "station_nodes", "edges")
        assertThat(report.alerted).isTrue
        verify(exactly = 1) { notifyRouter.dispatchConfirmed("system", "subway-graph", any(), capture(message)) }
        assertThat(message.captured.text).contains(
            "역 0개 (기준 650개 이상)",
            "<code>docker cp scripts/subway/. infra-postgres-1:/tmp/subway-load</code>",
            "<code>$LOAD_SQL_COMMAND</code>",
        )
        // 빈 표는 바로 넣는다 — 비우는 명령은 없다
        assertThat(message.captured.text).doesNotContain("TRUNCATE")
    }

    @Test
    fun `기준을 넘는 그래프에서는 통과하고 알림을 보내지 않는다`() {
        // given
        insertFullGraph()

        // when
        val report = service.check()

        // then
        assertThat(report.healthy).isTrue
        assertThat(report.alerted).isFalse
        verify(exactly = 0) { notifyRouter.dispatchConfirmed(any(), any(), any(), any()) }
    }

    @Test
    fun `고립 노드가 하나 있으면 그 항목만 실패하고 비우고 다시 넣는 안내를 알린다`() {
        // given — 이어진 그래프에 구간 없는 노드 하나
        insertFullGraph()
        insertNode(FULL_NODES + 1, station = 1, line = 3)

        // when
        val report = service.check()

        // then
        assertThat(report.failures).extracting("id", "detail")
            .containsExactly(tuple("isolated_nodes", "1개 (기준 0개 이하)"))
        assertThat(report.alerted).isTrue
        verify(exactly = 1) { notifyRouter.dispatchConfirmed("system", "subway-graph", any(), capture(message)) }
        assertThat(message.captured.text).contains(
            "데이터가 남아 있다",
            "<code>$TRUNCATE_SQL_COMMAND</code>",
            "<code>$LOAD_SQL_COMMAND</code>",
        )
    }

    @Test
    fun `환승 구간의 기본값 비율이 상한을 넘으면 그 항목만 실패한다`() {
        // given — 환승 구간을 모두 기본값으로
        insertFullGraph()
        jdbc.sql("UPDATE subway_edges SET is_fallback = true WHERE kind = 'transfer'").update()

        // when
        val report = service.check()

        // then
        assertThat(report.failures).extracting("id", "detail")
            .containsExactly(tuple("transfer_fallback_ratio", "100.0% (기준 85% 이하)"))
        assertThat(report.alerted).isTrue
    }

    @Test
    fun `환승 구간이 하나도 없는 그래프(규모는 충분)에서는 비율 항목만 실패한다`() {
        // given — 환승 구간을 지우고 열차 구간으로 채워 규모는 기준을 넘긴다
        insertFullGraph()
        jdbc.sql("DELETE FROM subway_edges WHERE kind = 'transfer'").update()
        jdbc.sql(
            """
            INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds)
            SELECT 10000 + i, i, i + 3, 'ride', 180 FROM generate_series(1, 1057) i
            """.trimIndent(),
        ).update()
        jdbc.sql(
            """
            INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds)
            SELECT 12000 + i, i + 3, i, 'ride', 180 FROM generate_series(1, 1057) i
            """.trimIndent(),
        ).update()

        // when
        val report = service.check()

        // then — 2,118 + 2,114 = 4,232개 열차 구간만 있다
        assertThat(report.failures).extracting("id", "detail")
            .containsExactly(tuple("transfer_fallback_ratio", "환승 구간 0개 — 그래프에 환승이 없다"))
    }

    // ── 관리 화면 ──────────────────────────────────────────────────────

    @Test
    fun `진단 결과 API — 기준을 넘는 그래프는 healthy true, 항목 5개, 복구 명령`() {
        // given
        insertFullGraph()

        // when / then
        mockMvc.get("/api/diagnosis") { header("Authorization", superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.healthy") { value(true) }
            jsonPath("$.data.items.length()") { value(5) }
            jsonPath("$.data.items[0].id") { value("stations") }
            jsonPath("$.data.items[0].label") { value("역") }
            jsonPath("$.data.items[0].passed") { value(true) }
            jsonPath("$.data.items[0].detail") { value("650개 (기준 650개 이상)") }
            jsonPath("$.data.items[4].id") { value("transfer_fallback_ratio") }
            jsonPath("$.data.items[4].judged") { value(true) }
            jsonPath("$.data.recovery.steps.length()") { value(3) }
            jsonPath("$.data.recovery.steps[0]") { value(TRUNCATE_SQL_COMMAND) }
            jsonPath("$.data.recovery.steps[2]") { value(LOAD_SQL_COMMAND) }
            jsonPath("$.data.recovery.summary") { value(LEFTOVER_SUMMARY) }
        }
        // 조회만 한다 — 알림을 보내지 않는다
        verify(exactly = 0) { notifyRouter.dispatchConfirmed(any(), any(), any(), any()) }
    }

    @Test
    fun `진단 결과 API — 빈 표는 healthy false, 앞의 세 항목만 실패, 바로 넣는 복구 안내`() {
        // when / then
        mockMvc.get("/api/diagnosis") { header("Authorization", superBearer) }.andExpect {
            status { isOk() }
            jsonPath("$.data.healthy") { value(false) }
            jsonPath("$.data.items[0].id") { value("stations") }
            jsonPath("$.data.items[0].passed") { value(false) }
            jsonPath("$.data.items[0].detail") { value("0개 (기준 650개 이상)") }
            jsonPath("$.data.items[1].passed") { value(false) }
            jsonPath("$.data.items[2].passed") { value(false) }
            jsonPath("$.data.items[3].passed") { value(true) }
            jsonPath("$.data.items[4].passed") { value(true) }
            jsonPath("$.data.items[4].judged") { value(false) }
            jsonPath("$.data.items[4].detail") { value("환승 구간 0개 — 판단하지 않음") }
            jsonPath("$.data.recovery.steps.length()") { value(2) }
            jsonPath("$.data.recovery.steps[0]") { value(COPY_SQL_COMMAND) }
            jsonPath("$.data.recovery.steps[1]") { value(LOAD_SQL_COMMAND) }
            jsonPath("$.data.recovery.summary") { value(EMPTY_SUMMARY) }
        }
        verify(exactly = 0) { notifyRouter.dispatchConfirmed(any(), any(), any(), any()) }
    }

    @Test
    fun `진단 결과 API — 일반 회원 403, 토큰 없이 401`() {
        // when / then
        mockMvc.get("/api/diagnosis") {
            header("Authorization", "Bearer ${jwtService.create("member@test.com", false)}")
        }.andExpect { status { isForbidden() } }
        mockMvc.get("/api/diagnosis").andExpect { status { isUnauthorized() } }
    }

    // ── 시험 데이터 ─────────────────────────────────────────────────────

    private fun truncateSubway() {
        jdbc.sql("TRUNCATE subway_edges, subway_station_nodes, subway_lines, subway_stations").update()
    }

    private fun insertLine(id: Long = 1) {
        jdbc.sql(
            """
            INSERT INTO subway_lines (id, code, name, headway_seconds) VALUES (:id, :code, '시험선', 120)
            """.trimIndent(),
        )
            .param("id", id)
            .param("code", "TEST_$id")
            .update()
    }

    /** 노드 [id] — 역 [station]·노선 [line] (기본은 노드 번호와 같은 역, 1호선) */
    private fun insertNode(id: Long, station: Long = id, line: Long = 1) {
        jdbc.sql(
            """
            INSERT INTO subway_station_nodes (id, station_id, line_id, station_code)
            VALUES (:id, :station, :line, :code)
            """.trimIndent(),
        )
            .param("id", id)
            .param("station", station)
            .param("line", line)
            .param("code", "N$id")
            .update()
    }

    private fun insertEdge(id: Long, from: Long, to: Long, kind: String = "ride", fallback: Boolean = false) {
        jdbc.sql(
            """
            INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds, is_fallback)
            VALUES (:id, :from, :to, :kind, 60, :fallback)
            """.trimIndent(),
        )
            .param("id", id)
            .param("from", from)
            .param("to", to)
            .param("kind", kind)
            .param("fallback", fallback)
            .update()
    }

    private fun insertStations(vararg ids: Long) {
        ids.forEach { id ->
            jdbc.sql(
                """
                INSERT INTO subway_stations (id, name, lat, lng, bjd_code, road_address)
                VALUES (:id, :name, 37.5, 127.0, '', '')
                """.trimIndent(),
            )
                .param("id", id)
                .param("name", "역$id")
                .update()
        }
    }

    /** 노드 1..n 을 한 방향으로 잇는다(forward: 1→2→…, 아니면 …→2→1). 노드 i 는 역 i 에 있다 */
    private fun insertChain(nodes: IntRange, forward: Boolean) {
        insertStations(*nodes.map(Int::toLong).toLongArray())
        nodes.forEach { insertNode(it.toLong()) }
        val pairs = nodes.zipWithNext()
        val directed = if (forward) pairs else pairs.map { (a, b) -> b to a }
        directed.forEachIndexed { i, (from, to) ->
            insertEdge((i + 1).toLong(), from.toLong(), to.toLong())
        }
    }

    /**
     * 기준을 넘기는 규모의 그래프 — 역 650·노선 10·노드 1,060(1~650 은 1호선, 651~1,060 은 역 1~410 의 2호선).
     * 구간은 이웃 노드 양방향(2,118)과 두 칸 건너 환승 양방향(2,116), 모두 기본값 아님 → 4,234개, 고립 노드 0
     */
    private fun insertFullGraph() {
        jdbc.sql(
            """
            INSERT INTO subway_lines (id, code, name, headway_seconds)
            SELECT i, 'T' || i, '시험' || i || '호선', 120 FROM generate_series(1, 10) i
            """.trimIndent(),
        ).update()
        jdbc.sql(
            """
            INSERT INTO subway_stations (id, name, lat, lng, bjd_code, road_address)
            SELECT i, '역' || i, 37.5, 127.0, '', '' FROM generate_series(1, 650) i
            """.trimIndent(),
        ).update()
        jdbc.sql(
            """
            INSERT INTO subway_station_nodes (id, station_id, line_id, station_code)
            SELECT i, (i - 1) % 650 + 1, (i - 1) / 650 + 1, 'N' || i FROM generate_series(1, 1060) i
            """.trimIndent(),
        ).update()
        jdbc.sql(
            """
            INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds)
            SELECT i, i, i + 1, 'ride', 120 FROM generate_series(1, 1059) i
            """.trimIndent(),
        ).update()
        jdbc.sql(
            """
            INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds)
            SELECT 2000 + i, i + 1, i, 'ride', 120 FROM generate_series(1, 1059) i
            """.trimIndent(),
        ).update()
        jdbc.sql(
            """
            INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds)
            SELECT 4000 + i, i, i + 2, 'transfer', 60 FROM generate_series(1, 1058) i
            """.trimIndent(),
        ).update()
        jdbc.sql(
            """
            INSERT INTO subway_edges (id, from_node_id, to_node_id, kind, duration_seconds)
            SELECT 6000 + i, i + 2, i, 'transfer', 60 FROM generate_series(1, 1058) i
            """.trimIndent(),
        ).update()
    }

    companion object {
        private const val FULL_NODES = 1_060L
        private const val COPY_SQL_COMMAND = "docker cp scripts/subway/. infra-postgres-1:/tmp/subway-load"
        private const val LOAD_SQL_COMMAND =
            "docker exec -w /tmp/subway-load/data infra-postgres-1 psql -U jjong -d scoophub " +
                "-v ON_ERROR_STOP=1 -f ../load.sql"
        private const val TRUNCATE_SQL_COMMAND =
            "docker exec infra-postgres-1 psql -U jjong -d scoophub " +
                "-c \"TRUNCATE subway_edges, subway_station_nodes, subway_lines, subway_stations\""
        private const val EMPTY_SUMMARY =
            "빈 표에 다시 넣는다(scripts/subway/load.sql). 저장소 루트에서 한 줄씩 실행:"
        private const val LEFTOVER_SUMMARY =
            "데이터가 남아 있다 — 표를 비운 뒤 다시 넣고, 마지막에 앱을 재생성한다" +
                "(backend/deploy.sh 안내대로. 읽어 둔 그래프는 재생성해야 바뀐다). 저장소 루트에서 한 줄씩 실행:"
    }
}
