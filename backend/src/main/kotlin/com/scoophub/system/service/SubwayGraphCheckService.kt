package com.scoophub.system.service

import com.scoophub.global.notify.NotifyCard
import com.scoophub.global.notify.NotifyMessage
import com.scoophub.global.notify.NotifyRouter
import com.scoophub.system.repository.SubwayGraphQueryRepository
import com.scoophub.system.vo.SubwayGraphStatsRow
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.util.Locale

private val log = KotlinLogging.logger {}

/**
 * 지하철 데이터·그래프 무결성 점검 — 사는곳 비교가 조용히 빈 칸을 내지 않게 한다(ADR-0007).
 * 지하철 표(V55)는 Flyway 가 아니라 `scripts/subway/load.sql` 로 사람이 한 번 넣는 정적 데이터다.
 * 새 DB·백업 복구 뒤 적재를 빠뜨리면 이어지지 않은 칸은 '—'로, 표가 통째로 비면 "잠시 뒤 다시 시도" 안내만 보이고
 * 운영자에게는 아무것도 알리지 않는다.
 * 크롤 헬스 잡(system/crawl_health, 매일 07:00)이 함께 돌리고, 실패가 있을 때만 system 라우트로 한 장을 보낸다.
 * 외부 API 는 부르지 않는다.
 */
@Service
class SubwayGraphCheckService(
    private val repository: SubwayGraphQueryRepository,
    private val notifyRouter: NotifyRouter,
    private val clock: Clock,
) {
    /** 점검 항목 하나 — 관리 화면 목록과 알림 문장을 같은 값으로 만든다 */
    data class Item(val id: String, val label: String, val passed: Boolean, val detail: String)

    data class Report(val items: List<Item>, val alerted: Boolean) {
        val failures: List<Item> get() = items.filter { !it.passed }
        val healthy: Boolean get() = failures.isEmpty()
    }

    /** 점검만 한다 — 관리 화면이 부른다. 알림을 보내지 않는다 */
    fun inspect(): List<Item> {
        val stats = repository.stats()
        return listOf(
            atLeast(ID_STATIONS, "역", stats.stations, MIN_STATIONS),
            atLeast(ID_STATION_NODES, "역-노선 노드", stats.stationNodes, MIN_STATION_NODES),
            atLeast(ID_EDGES, "구간", stats.edges, MIN_EDGES),
            atMost(ID_ISOLATED_NODES, "고립 노드", stats.isolatedNodes, MAX_ISOLATED_NODES),
            fallbackRatio(stats),
        )
    }

    /** 점검하고 실패가 있으면 알린다 */
    fun check(): Report {
        val items = inspect()
        val failures = items.filter { !it.passed }
        val alerted = failures.isNotEmpty() && dispatch(failures, clock.instant())
        return Report(items, alerted)
    }

    private fun atLeast(id: String, label: String, actual: Long, min: Long): Item =
        Item(id, label, actual >= min, "${format(actual)} (기준 ${format(min)} 이상)")

    private fun atMost(id: String, label: String, actual: Long, max: Long): Item =
        Item(id, label, actual <= max, "${format(actual)} (기준 ${format(max)})")

    /** 기본값 환승 비율(%) — 환승 구간이 하나도 없으면 판단하지 않는다(빈 표는 구간 검사가 이미 잡는다) */
    private fun fallbackRatio(stats: SubwayGraphStatsRow): Item {
        if (stats.transferEdges == 0L) {
            return Item(ID_FALLBACK_RATIO, "환승 기본값 비율", true, "환승 구간 0개 — 판단하지 않음")
        }
        val percent = stats.fallbackTransferEdges * PERCENT / stats.transferEdges
        val detail = String.format(Locale.ROOT, "%.1f%% (기준 %.0f%% 이하)", percent, MAX_FALLBACK_PERCENT)
        return Item(ID_FALLBACK_RATIO, "환승 기본값 비율", percent <= MAX_FALLBACK_PERCENT, detail)
    }

    private fun format(n: Long): String = String.format(Locale.ROOT, "%,d개", n)

    private fun dispatch(failures: List<Item>, now: Instant): Boolean {
        val today = now.atZone(SEOUL).toLocalDate()
        val lines = buildList {
            add("🩺 <b>지하철 데이터 점검</b>")
            add("🚇 <b>지하철 표가 비었거나 깨졌다</b> — 사는곳 비교 시간표 칸이 계산되지 않는다")
            failures.forEach { add("• ${NotifyCard.escapeHtml(it.label)} ${it.detail}") }
            add("복구 — 빈 표에 다시 넣는다(scripts/subway/load.sql):")
            RECOVERY_COMMANDS.forEach { add("<code>${NotifyCard.escapeHtml(it)}</code>") }
        }
        return try {
            notifyRouter.dispatch(
                CrawlHealthService.CATEGORY,
                PURPOSE,
                "${CrawlHealthService.CATEGORY}:$PURPOSE:$today",
                NotifyMessage(lines.joinToString("\n")),
            )
            true
        } catch (e: Exception) {
            log.warn { "subway_graph alert dispatch failed: ${e.message}" }
            false
        }
    }

    companion object {
        const val PURPOSE = "subway-graph"

        /**
         * 역 수 하한 — 기준을 정한 때(2026-12) 운영은 654개. 여유를 크게 두면 노선 몇 개가 통째로 빠져도 통과한다.
         * 역은 환승역을 노선마다 따로 세지 않아 노선 단위 유실은 [MIN_STATION_NODES] 가 잡는다.
         */
        const val MIN_STATIONS = 650L

        /**
         * 역-노선 노드 하한 — 운영 1,062개. 가장 작은 노선(공항철도 직통)이 노드 3개라
         * 어떤 노선이 통째로 빠져도 1,059 이하가 된다.
         */
        const val MIN_STATION_NODES = 1_060L

        /** 구간(열차 + 환승) 하한 — 운영 3,404개(열차 2,074·환승 1,330). 가장 작은 노선이 빠져도 구간 26개가 함께 빠진다 */
        const val MIN_EDGES = 3_400L

        /** 고립 노드(어느 방향에도 구간이 없는 역-노선) 상한 — 하나면 그 역의 칸은 영원히 '—'다 */
        const val MAX_ISOLATED_NODES = 0L

        /**
         * 기본값 환승 비율(%) 상한 — 운영은 1,059/1,330 = 79.6% 다. 목표하는 50% 는 환승 CSV 를 보강한 뒤의 값이라
         * 지금 두면 매일 알린다. 현재값보다 5%p 넘게 뭉개졌을 때만 알린다.
         */
        const val MAX_FALLBACK_PERCENT = 85.0

        /** 알림·관리 화면에 그대로 실을 복구 명령 — 순서대로 실행한다(`scripts/subway/load.sql` 머리말) */
        val RECOVERY_COMMANDS: List<String> = listOf(
            "docker cp scripts/subway/. infra-postgres-1:/tmp/subway-load",
            "docker exec -w /tmp/subway-load/data infra-postgres-1 psql -U jjong -d scoophub -f ../load.sql",
        )

        private const val ID_STATIONS = "stations"
        private const val ID_STATION_NODES = "station_nodes"
        private const val ID_EDGES = "edges"
        private const val ID_ISOLATED_NODES = "isolated_nodes"
        private const val ID_FALLBACK_RATIO = "transfer_fallback_ratio"
        private const val PERCENT = 100.0
        private val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
    }
}
