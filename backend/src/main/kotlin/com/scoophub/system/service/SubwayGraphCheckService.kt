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
    /**
     * 점검 항목 하나 — 관리 화면 목록과 알림 문장을 같은 값으로 만든다.
     * [judged] 가 거짓이면 판단할 데이터가 없다는 뜻이고(빈 표의 비율) 실패로 세지 않는다.
     */
    data class Item(
        val id: String,
        val label: String,
        val passed: Boolean,
        val detail: String,
        val judged: Boolean = true,
    )

    /** 복구 안내 — [summary] 한 문장과 저장소 루트에서 순서대로 실행하는 명령 [steps] */
    data class Recovery(val summary: String, val steps: List<String>)

    /** 점검 결과 — 항목과 표의 상태에 맞는 복구 안내 */
    data class Result(val items: List<Item>, val recovery: Recovery) {
        val failures: List<Item> get() = items.filter { !it.passed }
        val healthy: Boolean get() = failures.isEmpty()
    }

    /** [alerted] 는 라우터가 보냈다고 보고했느냐다 — 라우트가 없거나 발송이 실패하면 거짓(하루 중복 스킵은 참) */
    data class Report(val result: Result, val alerted: Boolean) {
        val items: List<Item> get() = result.items
        val failures: List<Item> get() = result.failures
        val healthy: Boolean get() = result.healthy
        val recovery: Recovery get() = result.recovery
    }

    /** 점검만 한다 — 관리 화면이 부른다. 알림을 보내지 않는다 */
    fun inspect(): Result {
        val stats = repository.stats()
        val items = listOf(
            atLeast(ID_STATIONS, "역", stats.stations, MIN_STATIONS),
            atLeast(ID_STATION_NODES, "역-노선 노드", stats.stationNodes, MIN_STATION_NODES),
            atLeast(ID_EDGES, "구간", stats.edges, MIN_EDGES),
            atMost(ID_ISOLATED_NODES, "고립 노드", stats.isolatedNodes, MAX_ISOLATED_NODES),
            fallbackRatio(stats),
        )
        return Result(items, recovery(stats))
    }

    /** 점검하고 실패가 있으면 알린다 */
    fun check(): Report {
        val result = inspect()
        val alerted = result.failures.isNotEmpty() && dispatch(result.failures, result.recovery, clock.instant())
        return Report(result, alerted)
    }

    private fun atLeast(id: String, label: String, actual: Long, min: Long): Item =
        Item(id, label, actual >= min, "${format(actual)} (기준 ${format(min)} 이상)")

    private fun atMost(id: String, label: String, actual: Long, max: Long): Item =
        Item(id, label, actual <= max, "${format(actual)} (기준 ${format(max)} 이하)")

    /**
     * 환승 기본값 비율(%) — 표가 통째로 비어 있으면 판단하지 않는다(구간 검사가 이미 실패한다).
     * 그래프가 있는데 환승 구간이 하나도 없으면 환승 데이터가 빠진 것이므로 실패다.
     * 판정은 보이는 값(소수 첫째 자리)으로 한다 — "85.0%"로 보이는데 실패하면 읽는 사람이 어리둥절해진다.
     */
    private fun fallbackRatio(stats: SubwayGraphStatsRow): Item {
        if (stats.edges == 0L) {
            return Item(
                ID_FALLBACK_RATIO,
                LABEL_FALLBACK_RATIO,
                passed = true,
                detail = "환승 구간 0개 — 판단하지 않음",
                judged = false,
            )
        }
        if (stats.transferEdges == 0L) {
            return Item(ID_FALLBACK_RATIO, LABEL_FALLBACK_RATIO, passed = false, detail = "환승 구간 0개 — 그래프에 환승이 없다")
        }
        val percent = stats.fallbackTransferEdges * PERCENT / stats.transferEdges
        val shown = Math.round(percent * DISPLAY_SCALE) / DISPLAY_SCALE
        val detail = String.format(Locale.ROOT, "%.1f%% (기준 %.0f%% 이하)", shown, MAX_FALLBACK_PERCENT)
        return Item(ID_FALLBACK_RATIO, LABEL_FALLBACK_RATIO, passed = shown <= MAX_FALLBACK_PERCENT, detail = detail)
    }

    /**
     * 빈 표면 바로 넣고, 데이터가 남아 있으면 비운 뒤 넣는다 — `load.sql` 은 PK 가 겹치면 통째로 롤백된다.
     * 빈 표는 세 규모가 모두 0 인 때다. 깨진 그래프가 비어 있지 않으면 서버가 그걸 읽어 뒀으므로 재생성까지 안내한다.
     */
    private fun recovery(stats: SubwayGraphStatsRow): Recovery =
        if (stats.stations == 0L && stats.stationNodes == 0L && stats.edges == 0L) EMPTY_RECOVERY else LEFTOVER_RECOVERY

    private fun format(n: Long): String = String.format(Locale.ROOT, "%,d개", n)

    private fun dispatch(failures: List<Item>, recovery: Recovery, now: Instant): Boolean {
        val today = now.atZone(SEOUL).toLocalDate()
        val lines = buildList {
            add("🩺 <b>지하철 데이터 점검</b>")
            add("🚇 <b>지하철 표가 비었거나 깨졌다</b> — 사는곳 비교 시간표 칸이 계산되지 않는다")
            failures.forEach { add("• ${NotifyCard.escapeHtml(it.label)} ${it.detail}") }
            add("복구 — ${NotifyCard.escapeHtml(recovery.summary)}")
            recovery.steps.forEach { add("<code>${NotifyCard.escapeHtml(it)}</code>") }
        }
        return try {
            notifyRouter.dispatchConfirmed(
                CrawlHealthService.CATEGORY,
                PURPOSE,
                "${CrawlHealthService.CATEGORY}:$PURPOSE:$today",
                NotifyMessage(lines.joinToString("\n")),
            )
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
         * 환승 기본값 비율(%) 상한 — 운영은 1,059/1,330 = 79.6% 다. 목표하는 50% 는 환승 CSV 를 보강한 뒤의 값이라
         * 지금 두면 매일 알린다. 현재값보다 5%p 넘게 뭉개졌을 때만 알린다.
         */
        const val MAX_FALLBACK_PERCENT = 85.0

        /** `scripts/subway/load.sql` 을 운영 컨테이너에 맞춘 것. ON_ERROR_STOP 이 없으면 적재가 실패해도 psql 이 0 으로 끝난다 */
        private val LOAD_COMMANDS: List<String> = listOf(
            "docker cp scripts/subway/. infra-postgres-1:/tmp/subway-load",
            "docker exec -w /tmp/subway-load/data infra-postgres-1 psql -U jjong -d scoophub " +
                "-v ON_ERROR_STOP=1 -f ../load.sql",
        )

        /** 빈 표가 아니면 먼저 비운다 — `load.sql` 이 PK 충돌로 통째로 롤백되는 것을 막는다 */
        private const val TRUNCATE_COMMAND =
            "docker exec infra-postgres-1 psql -U jjong -d scoophub " +
                "-c \"TRUNCATE subway_edges, subway_station_nodes, subway_lines, subway_stations\""

        /** 빈 표(새 DB·적재를 빠뜨린 복구)용 — 바로 넣는다. 명령은 저장소 루트에서 실행한다(`scripts/subway/.` 가 상대 경로다) */
        private val EMPTY_RECOVERY = Recovery(
            summary = "빈 표에 다시 넣는다(scripts/subway/load.sql). 저장소 루트에서 한 줄씩 실행:",
            steps = LOAD_COMMANDS,
        )

        /**
         * 데이터가 남아 있는 깨진 그래프용 — 먼저 비운다. 앱은 읽어 둔 그래프를 다시 읽지 않으니 재생성까지 한다.
         * 재생성 명령은 따로 만들지 않는다 — 배포 절차(backend/deploy.sh)가 이 저장소의 유일한 공식 경로다.
         */
        private val LEFTOVER_RECOVERY = Recovery(
            summary = "데이터가 남아 있다 — 표를 비운 뒤 다시 넣고, 마지막에 앱을 재생성한다" +
                "(backend/deploy.sh 안내대로. 읽어 둔 그래프는 재생성해야 바뀐다). 저장소 루트에서 한 줄씩 실행:",
            steps = listOf(TRUNCATE_COMMAND) + LOAD_COMMANDS,
        )

        private const val ID_STATIONS = "stations"
        private const val ID_STATION_NODES = "station_nodes"
        private const val ID_EDGES = "edges"
        private const val ID_ISOLATED_NODES = "isolated_nodes"
        private const val ID_FALLBACK_RATIO = "transfer_fallback_ratio"
        private const val LABEL_FALLBACK_RATIO = "환승 기본값 비율"
        private const val PERCENT = 100.0

        /** 비율은 소수 첫째 자리까지 보이고 그 값으로 판정한다 */
        private const val DISPLAY_SCALE = 10.0
        private val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
    }
}
