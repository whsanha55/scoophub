package com.scoophub.system.service

import com.scoophub.global.notify.DiscordMarkdown
import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.system.repository.SubwayGraphQueryRepository
import com.scoophub.system.vo.SubwayGraphStatsRow
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.tuple
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class SubwayGraphCheckServiceTest {
    private val now: Instant = Instant.parse("2026-12-16T22:00:00Z") // 12/17 07:00 KST
    private val clock = Clock.fixed(now, ZoneOffset.UTC)
    private val repository = mockk<SubwayGraphQueryRepository>()
    private val notifyRouter = mockk<NotifyRouter>(relaxed = true)
    private val service = SubwayGraphCheckService(repository, notifyRouter, clock)
    private val message = slot<NotifyMessage>()

    /** 2026-12-16 운영 값 — 역 654·노드 1,062·구간 3,404(열차 2,074 + 환승 1,330, 그중 기본값 1,059)·고립 노드 0 */
    private fun stats(
        stations: Long = 654,
        nodes: Long = 1_062,
        edges: Long = 3_404,
        transfers: Long = 1_330,
        fallbacks: Long = 1_059,
        isolated: Long = 0,
    ) = SubwayGraphStatsRow(
        stations = stations,
        stationNodes = nodes,
        edges = edges,
        transferEdges = transfers,
        fallbackTransferEdges = fallbacks,
        isolatedNodes = isolated,
    )

    private fun captured(): String {
        verify(exactly = 1) { notifyRouter.dispatch("system", "subway-graph", any(), capture(message)) }
        return message.captured.text
    }

    @Test
    fun `운영 값은 다섯 항목 모두 통과하고 알림을 보내지 않는다`() {
        // given
        every { repository.stats() } returns stats()

        // when
        val report = service.check()

        // then
        assertThat(report.healthy).isTrue
        assertThat(report.alerted).isFalse
        assertThat(report.items).extracting("id", "detail").containsExactly(
            tuple("stations", "654개 (기준 650개 이상)"),
            tuple("station_nodes", "1,062개 (기준 1,060개 이상)"),
            tuple("edges", "3,404개 (기준 3,400개 이상)"),
            tuple("isolated_nodes", "0개 (기준 0개)"),
            tuple("transfer_fallback_ratio", "79.6% (기준 85% 이하)"),
        )
        verify(exactly = 0) { notifyRouter.dispatch(any(), any(), any(), any()) }
    }

    @Test
    fun `표가 비어 있으면 규모 검사가 실패하고 복구 명령을 담아 system 라우트로 알린다`() {
        // given
        every { repository.stats() } returns stats(stations = 0, nodes = 0, edges = 0, transfers = 0, fallbacks = 0)

        // when
        val report = service.check()

        // then
        assertThat(report.failures.map { it.id }).containsExactly("stations", "station_nodes", "edges")
        assertThat(report.alerted).isTrue
        verify(exactly = 1) {
            notifyRouter.dispatch("system", "subway-graph", "system:subway-graph:2026-12-17", any())
        }
        val text = captured()
        // 알림 전문 — 실패한 항목만 실고(통과한 고립 노드·비율은 올리지 않는다) 복구 명령은 코드 태그 안에 둔다
        assertThat(text).isEqualTo(
            """
            🩺 <b>지하철 데이터 점검</b>
            🚇 <b>지하철 표가 비었거나 깨졌다</b> — 사는곳 비교 시간표 칸이 계산되지 않는다
            • 역 0개 (기준 650개 이상)
            • 역-노선 노드 0개 (기준 1,060개 이상)
            • 구간 0개 (기준 3,400개 이상)
            복구 — 빈 표에 다시 넣는다(scripts/subway/load.sql):
            <code>docker cp scripts/subway/. infra-postgres-1:/tmp/subway-load</code>
            <code>docker exec -w /tmp/subway-load/data infra-postgres-1 psql -U jjong -d scoophub -f ../load.sql</code>
            """.trimIndent(),
        )
    }

    @Test
    fun `알림은 system 라우트의 채널인 Discord 마크다운으로도 태그가 남지 않고 복구 명령이 코드로 보인다`() {
        // given
        every { repository.stats() } returns stats(stations = 0, nodes = 0, edges = 0, transfers = 0, fallbacks = 0)

        // when
        service.check()
        val discord = DiscordMarkdown.fromTelegramHtml(captured())

        // then
        assertThat(discord).contains(
            "**지하철 데이터 점검**",
            "**지하철 표가 비었거나 깨졌다** — 사는곳 비교 시간표 칸이 계산되지 않는다",
            "`docker cp scripts/subway/. infra-postgres-1:/tmp/subway-load`",
            "`docker exec -w /tmp/subway-load/data infra-postgres-1 psql -U jjong -d scoophub -f ../load.sql`",
        )
        assertThat(discord).doesNotContain("<b>", "</b>", "<code>", "</code>")
    }

    @Test
    fun `기준은 경계값을 포함한다 — 650·1,060·3,400개, 85%`() {
        // given
        every { repository.stats() } returns
            stats(stations = 650, nodes = 1_060, edges = 3_400, transfers = 100, fallbacks = 85)

        // when / then
        assertThat(service.check().healthy).isTrue

        // given — 하나씩만 모자라도
        every { repository.stats() } returns stats(stations = 649, nodes = 1_059, edges = 3_399)

        // when / then
        assertThat(service.check().failures.map { it.id }).containsExactly("stations", "station_nodes", "edges")
    }

    @Test
    fun `노선 하나가 통째로 빠져도 걸린다 — 가장 작은 노선과 2호선`() {
        // given — 공항철도 직통(가장 작은 노선)이 노드 3개·구간 26개와 함께 빠진 값
        every { repository.stats() } returns stats(nodes = 1_059, edges = 3_378)

        // when / then
        assertThat(service.check().failures.map { it.id }).containsExactly("station_nodes", "edges")

        // given — 2호선이 역 43개·노드 43개·구간 164개와 함께 빠진 값. 옛 기준(600·1,000·3,000)으로는 통과하던 값이다
        every { repository.stats() } returns stats(stations = 611, nodes = 1_019, edges = 3_240)

        // when / then
        assertThat(service.check().failures.map { it.id }).containsExactly("stations", "station_nodes", "edges")
    }

    @Test
    fun `고립 노드가 있으면 실패한다 — 구간이 하나도 없는 노드 수`() {
        // given
        every { repository.stats() } returns stats(isolated = 2)

        // when
        val report = service.check()

        // then
        assertThat(report.failures).extracting("id", "detail")
            .containsExactly(tuple("isolated_nodes", "2개 (기준 0개)"))
        assertThat(report.alerted).isTrue
        assertThat(captured()).contains("고립 노드 2개 (기준 0개)")
    }

    @Test
    fun `환승 기본값 비율이 상한(85%)을 넘으면 실패한다 — 85% 는 통과`() {
        // given
        every { repository.stats() } returns stats(transfers = 100, fallbacks = 86)

        // when
        val report = service.check()

        // then
        assertThat(report.failures).extracting("id", "detail")
            .containsExactly(tuple("transfer_fallback_ratio", "86.0% (기준 85% 이하)"))
        assertThat(captured()).contains("환승 기본값 비율 86.0% (기준 85% 이하)")
    }

    @Test
    fun `환승 구간이 하나도 없으면 비율은 판단하지 않는다`() {
        // given
        every { repository.stats() } returns stats(transfers = 0, fallbacks = 0)

        // when
        val report = service.check()

        // then
        assertThat(report.healthy).isTrue
        assertThat(report.items.last().detail).isEqualTo("환승 구간 0개 — 판단하지 않음")
    }

    @Test
    fun `inspect 는 점검만 한다 — 관리 화면이 부르면 알림을 보내지 않는다`() {
        // given
        every { repository.stats() } returns stats(stations = 0, nodes = 0, edges = 0, transfers = 0, fallbacks = 0)

        // when
        val items = service.inspect()

        // then
        assertThat(items.map { it.passed }).containsExactly(false, false, false, true, true)
        verify(exactly = 0) { notifyRouter.dispatch(any(), any(), any(), any()) }
    }

    @Test
    fun `알림 발송이 실패해도 점검 결과는 그대로 돌아온다`() {
        // given
        every { repository.stats() } returns stats(stations = 0, nodes = 0, edges = 0, transfers = 0, fallbacks = 0)
        every { notifyRouter.dispatch(any(), any(), any(), any()) } throws IllegalStateException("boom")

        // when
        val report = service.check()

        // then
        assertThat(report.failures).hasSize(3)
        assertThat(report.alerted).isFalse
    }
}
