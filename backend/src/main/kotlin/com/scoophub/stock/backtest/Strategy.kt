package com.scoophub.stock.backtest

import com.scoophub.stock.vo.Candle
import java.time.LocalDate

/**
 * 백테스트 전략 — `positions[t]` 은 t 종가로 정한 목표 배분(0 이상). 엔진이 다음 날 시가에 반영한다(룩어헤드 없음).
 * [crossSectional] 가 false 인 종목별 전략은 "각 종목을 1/N 씩" 보유하는 것으로 정규화해 총 비중 ≤ 1,
 * true 인 횡단 전략(모멘텀 순위)은 전략이 주는 비중을 그대로 쓴다(합 ≤ 1).
 * 공통 필터(종목별 전략 전부): adx_min(0=끔) · obv_up(1=OBV 상승 종목만) · above_sma200(1=200일선 위 종목만).
 * 공통 오버레이: vol_target(연율 실현변동성 목표, 0=끔) — 20일 실현변동성이 목표보다 높으면 비중을 목표/실현 으로 줄인다(상한 1).
 */
interface Strategy {
    val id: String
    val family: String
    val description: String
    val crossSectional: Boolean get() = false

    /** 기본 파라미터 */
    val defaults: Map<String, Double>

    /** walk-forward 격자 — 비어 있으면 기본값만 */
    val grid: Map<String, List<Double>>

    /** dates 는 공통 캘린더. 그 종목이 안 거래한 날은 직전 비중 유지, 상장 전은 0 */
    fun positions(
        universe: Map<String, List<Candle>>,
        dates: List<LocalDate>,
        params: Map<String, Double>,
    ): Map<String, DoubleArray>

    fun p(params: Map<String, Double>, key: String): Double = params[key] ?: defaults.getValue(key)
}

/** 종목별 전략 공통 — 종목의 실제 캔들 위에서 비중 시계열을 만들고 필터·변동성 조준을 적용한 뒤 공통 캘린더로 매핑 */
abstract class PerTickerStrategy : Strategy {
    override val crossSectional = false

    /** 캔들 i 종가 기준 신호(0 또는 1) 시계열 — 종목당 한 번 계산. 실제 비중은 필터·vol_target 을 거쳐 0~1 */
    abstract fun weights(candles: List<Candle>, params: Map<String, Double>): DoubleArray

    override fun positions(
        universe: Map<String, List<Candle>>,
        dates: List<LocalDate>,
        params: Map<String, Double>,
    ): Map<String, DoubleArray> = universe.mapValues { (_, raw) ->
        val candles = raw.sortedBy { it.date }
        val out = DoubleArray(dates.size)
        if (candles.isEmpty()) return@mapValues out
        val closes = candles.map { it.close }.toDoubleArray()
        val adx = if (p(params, "adx_min") > 0) Indicators.adx(candles) else null
        val obv = if (p(params, "obv_up") > 0) Indicators.obvRising(candles) else null
        val sma200 = if (p(params, "above_sma200") > 0) Indicators.sma(closes, 200) else null
        val w = weights(candles, params)
        val target = p(params, "vol_target")
        val vol = if (target > 0) Indicators.realizedVol(closes, 20) else null
        val pos = DoubleArray(candles.size) { i ->
            val ok =
                (adx == null || adx[i] >= p(params, "adx_min")) &&
                    (obv == null || obv[i] > 0) &&
                    (sma200 == null || !sma200[i].isNaN() && closes[i] > sma200[i])
            if (!(w[i] > 0 && ok)) {
                0.0
            } else if (vol != null && !vol[i].isNaN() && vol[i] > target) {
                target / vol[i]
            } else {
                1.0
            }
        }
        val indexByDate = HashMap<LocalDate, Int>(candles.size)
        candles.forEachIndexed { i, c -> indexByDate[c.date] = i }
        var carry = 0.0
        for (t in dates.indices) {
            val i = indexByDate[dates[t]]
            if (i != null) carry = pos[i]
            out[t] = carry
        }
        out
    }

    companion object {
        val FILTER_DEFAULTS: Map<String, Double> =
            mapOf("adx_min" to 0.0, "obv_up" to 0.0, "above_sma200" to 0.0, "vol_target" to 0.0)
        val FILTER_GRID: Map<String, List<Double>> =
            mapOf("adx_min" to listOf(0.0, 20.0), "obv_up" to listOf(0.0, 1.0), "above_sma200" to listOf(0.0, 1.0))
    }
}
