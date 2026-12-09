package com.scoophub.stock.vo

import java.time.Instant
import java.time.LocalDate

/** backtest_run 조회 프로젝션. JSONB 열은 문자열 그대로 — 응답 DTO 가 JsonNode 로 한 번만 파싱한다 */
data class BacktestRunRow(
    val id: Long,
    val strategyId: String,
    val family: String,
    val mode: String,
    val params: String,
    val grid: String,
    val metrics: String,
    val equity: String,
    val detail: String,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val tickers: Int,
    val durationMs: Int,
    val createdAt: Instant,
)
