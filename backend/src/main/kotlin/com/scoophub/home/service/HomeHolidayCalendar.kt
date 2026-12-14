package com.scoophub.home.service

import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.beans.factory.config.YamlProcessor
import org.springframework.core.io.Resource
import org.springframework.core.io.ResourceLoader
import org.springframework.stereotype.Component
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap

private val log = KotlinLogging.logger {}

/**
 * 공휴일 달력 — classpath 의 [LOCATION] 정적 목록. 출처와 갱신 방법은 파일 머리말에 있다.
 * 주말은 적혀 있지 않다(잡이 따로 건너뛴다). 목록에 없는 해를 물으면 해마다 한 번 경고한다 — 갱신을 놓치면 공휴일을 재게 된다
 */
@Component
class HomeHolidayCalendar(resourceLoader: ResourceLoader) {
    private val holidays: Map<LocalDate, String> = load(resourceLoader.getResource(LOCATION)).also {
        check(it.isNotEmpty()) { "$LOCATION 에 공휴일이 없다" }
    }
    private val years: Set<Int> = holidays.keys.mapTo(mutableSetOf()) { it.year }
    private val warnedYears = ConcurrentHashMap.newKeySet<Int>()

    fun isHoliday(date: LocalDate): Boolean {
        if (date.year !in years && warnedYears.add(date.year)) {
            log.warn { "공휴일 목록에 ${date.year}년이 없다 — $LOCATION 을 갱신해야 한다" }
        }
        return date in holidays
    }

    /** 목록이 덮는 해 — 오름차순 */
    fun coveredYears(): List<Int> = years.sorted()

    private fun load(resource: Resource): Map<LocalDate, String> {
        val entries = mutableListOf<Pair<LocalDate, String>>()
        object : YamlProcessor() {
            fun read(document: (Map<String, Any>) -> Unit) {
                setResources(resource)
                process { _, map -> document(map) }
            }
        }.read { document ->
            val list = document["holidays"] as? List<*> ?: emptyList<Any>()
            list.mapNotNull { it as? Map<*, *> }.forEach { entry ->
                val date = entry["date"]?.toString() ?: return@forEach
                entries += LocalDate.parse(date) to entry["name"]?.toString().orEmpty()
            }
        }
        return entries.toMap()
    }

    companion object {
        const val LOCATION = "classpath:home/holidays.yml"
    }
}
