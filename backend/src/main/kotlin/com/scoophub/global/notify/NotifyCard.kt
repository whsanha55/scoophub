package com.scoophub.global.notify

import com.scoophub.global.crawl.repository.CrawlDataRepository
import com.scoophub.global.jackson.elements
import com.scoophub.global.jackson.scalar
import org.springframework.stereotype.Component
import tools.jackson.databind.JsonNode
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/**
 * legacy `core/notify/card.py` — 발신 카드 포맷팅 + weather enrich.
 * enrich 반환 null 이면 발송 스킵.
 *
 * - weather: crawl_data(weather, snapshot) → 온도/대기질/주간예보
 * - 그 외 카테고리는 enrich 대상이 아니며 base 카드를 그대로 쓴다.
 *   (community/feed batch enrich 는 2026-11-30 해당 크롤러 제거와 함께 삭제)
 */
@Component
class NotifyCard(private val crawlDataRepository: CrawlDataRepository) {
    /** 카테고리별 enrich 진입. null 반환 시 발송 스킵 */
    fun enrich(category: String, detail: String, text: String): String? {
        if (category == "weather") {
            val body = enrichWeather() ?: return null
            return formatDefault("weather", detail, 0, body)
        }
        // 미정의 카테고리 — base 카드 그대로(degrade)
        return text
    }

    // ── weather ───────────────────────────────────────────────────────

    /** crawl_data(weather, snapshot) 최신 → 현재날씨+대기질+주간예보 */
    private fun enrichWeather(): String? {
        val row = crawlDataRepository.findFirstByCategoryAndPurposeOrderByDateAtDesc("weather", "snapshot")
            ?: return null
        val resp = row.response

        val lines = mutableListOf<String>()

        // 1줄: 온도(체감) · 상태 · 습도
        val parts = mutableListOf<String>()
        resp.scalar("temperature")?.let { temp ->
            var t = "${escapeHtml(temp)}°C"
            resp.scalar("feels_like")?.let { feels -> t += "(체감 ${escapeHtml(feels)})" }
            parts.add(t)
        }
        resp.scalar("condition")?.let { parts.add(escapeHtml(it)) }
        resp.scalar("humidity")?.let { parts.add("습도 ${escapeHtml(it)}%") }
        if (parts.isNotEmpty()) {
            lines.add(parts.joinToString(" · "))
        }

        // 2줄: 오늘 최저/최고 (weekly_forecast[0] = 오늘)
        val weekly = resp["weekly_forecast"].elements()
        val today = weekly.firstOrNull()
        val todayLo = today?.scalar("mintempC")
        val todayHi = today?.scalar("maxtempC")
        if (todayLo != null && todayHi != null) {
            lines.add("오늘 최저 ${escapeHtml(todayLo)}°/최고 ${escapeHtml(todayHi)}°")
        }

        // 3줄: 미세먼지 · 초미세먼지 · 자외선 (등급 + 수치)
        val airParts = mutableListOf<String>()
        resp.scalar("pm10_grade")?.let { grade ->
            var seg = "미세먼지 ${escapeHtml(grade)}"
            num(resp["pm10"])?.let { seg += "($it)" }
            airParts.add(seg)
        }
        resp.scalar("pm25_grade")?.let { grade ->
            var seg = "초미세먼지 ${escapeHtml(grade)}"
            num(resp["pm25"])?.let { seg += "($it)" }
            airParts.add(seg)
        }
        resp.scalar("uv_grade")?.let { airParts.add("자외선 ${escapeHtml(it)}") }
        if (airParts.isNotEmpty()) {
            lines.add(airParts.joinToString(" · "))
        }

        // 4줄: 예보 (오늘[0]은 위 오늘 줄과 중복 → 제외, 내일~모레)
        val forecast = weekly.drop(1)
        if (forecast.isNotEmpty()) {
            val dayStrs = forecast.mapNotNull { day ->
                val wday = weekdayKo(day.scalar("date").orEmpty())
                val mn = day.scalar("mintempC")
                val mx = day.scalar("maxtempC")
                val rainPct = day["hourly"].elements()
                    .mapNotNull { it.scalar("chanceofrain")?.toIntOrNull() }
                    .maxOrNull()

                var seg = wday
                if (mn != null && mx != null) {
                    seg += " ${escapeHtml(mn)}/${escapeHtml(mx)}"
                }
                if (rainPct != null && rainPct >= 30) {
                    seg += " 비${escapeHtml(rainPct)}%"
                }
                seg.trim().ifEmpty { null }
            }
            if (dayStrs.isNotEmpty()) {
                lines.add("예보: " + dayStrs.joinToString(" · "))
            }
        }

        if (lines.isEmpty()) {
            return null
        }
        return lines.joinToString("\n")
    }

    companion object {
        /** 큰 섹터(category)별 토픽 이모지 — formatCard 표식 */
        private val EMOJI = mapOf(
            "news" to "📰",
            "weather" to "🌤",
            "stock" to "📈",
        )

        /** HTML 특수문자 이스케이프. 동적 텍스트 전부 적용 */
        fun escapeHtml(s: Any?): String = when (s) {
            null -> ""
            else -> s.toString().replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        }

        /** base 카드 — 헤더(emoji+category+detail) + 신규 건수 */
        fun formatCard(category: String, detail: String, itemsNew: Int, itemsFetched: Int = 0): String {
            var head = "${EMOJI[category] ?: "🔔"} [${escapeHtml(category)}"
            if (detail.isNotEmpty()) {
                head += " · ${escapeHtml(detail)}"
            }
            head += "]"
            var body = "신규 ${itemsNew}건"
            if (itemsFetched != 0) {
                body += " (총 ${itemsFetched}건)"
            }
            return "$head\n$body"
        }

        /** enrich 결과 카드 — 헤더 + body. count 0 이면 건수 줄 생략 */
        fun formatDefault(name: String, detail: String, count: Int, body: String): String {
            var head = "${EMOJI[name] ?: "🔔"} [${escapeHtml(name)}"
            if (detail.isNotEmpty()) {
                head += " · ${escapeHtml(detail)}"
            }
            head += "]"
            val countPart = if (count != 0) "신규 ${count}건\n" else ""
            return "$head\n$countPart$body"
        }

        /** 'YYYY-MM-DD' → 한국 요일. 파싱 실패 시 빈 문자열 */
        fun weekdayKo(dateStr: String): String = try {
            val dow = LocalDate.parse(dateStr, DateTimeFormatter.ISO_LOCAL_DATE).dayOfWeek.value // 1=월..7=일
            listOf("월", "화", "수", "목", "금", "토", "일")[dow - 1]
        } catch (e: Exception) {
            ""
        }

        /** 대기질 수치 정수 반올림 → str. null/변환불가 → null (단위 µg/m³) */
        fun num(value: JsonNode?): String? {
            if (value == null || value.isNull) {
                return null
            }
            val d = value.asDouble(Double.NaN)
            return if (d.isNaN()) null else Math.round(d).toString()
        }
    }
}
