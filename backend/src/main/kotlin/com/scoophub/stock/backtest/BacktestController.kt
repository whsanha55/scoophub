package com.scoophub.stock.backtest

import com.scoophub.global.api.ApiResponse
import com.scoophub.global.api.ResponseMeta
import com.scoophub.global.auth.SuperOnly
import io.github.oshai.kotlinlogging.KotlinLogging
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock

private val log = KotlinLogging.logger {}

/** 백테스트 실험 API — 전략 목록·실행(super)·기록 조회. 기존 GET /stock/backtest(골든크로스 단일 규칙)는 그대로 둔다. */
@RestController
@RequestMapping("/api/stock/backtest")
@Tag(name = "Stock Backtest", description = "전략 백테스트 엔진 — walk-forward 격자탐색, 실행 기록")
class BacktestController(private val service: BacktestService, private val clock: Clock) {
    @Operation(summary = "전략 목록 — 기본 파라미터·격자")
    @GetMapping("/strategies")
    fun strategies(): ApiResponse<List<Map<String, Any?>>> =
        ApiResponse.ok(service.strategyInfos(), ResponseMeta(clock.instant()))

    @Operation(summary = "백테스트 실행(super) — mode=walk_forward(격차 탐색, 기본) | full(파라미터 고정, 전체 구간). 결과를 저장하고 반환")
    @SuperOnly
    @PostMapping("/runs")
    fun run(@RequestBody req: BacktestService.Request): ApiResponse<BacktestRunRecord> = try {
        ApiResponse.ok(service.run(req), ResponseMeta(clock.instant()))
    } catch (e: IllegalArgumentException) {
        throw ResponseStatusException(HttpStatus.BAD_REQUEST, e.message)
    }

    @Operation(summary = "실행 기록 목록(에쿼티 제외)")
    @GetMapping("/runs")
    fun list(@RequestParam(defaultValue = "20") limit: Int): ApiResponse<List<BacktestRunRecord>> =
        ApiResponse.ok(service.list(limit), ResponseMeta(clock.instant()))

    @Operation(summary = "실행 기록 1건(에쿼티·창 정보 포함)")
    @GetMapping("/runs/{id}")
    fun find(@PathVariable id: Long): ApiResponse<BacktestRunRecord> =
        service.find(id)?.let { ApiResponse.ok(it, ResponseMeta(clock.instant())) }
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "backtest run not found: $id")
}
