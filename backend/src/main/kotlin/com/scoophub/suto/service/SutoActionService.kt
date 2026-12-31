package com.scoophub.suto.service

import com.scoophub.suto.dto.SutoActionEventResponse
import com.scoophub.suto.dto.SutoActionEventsResponse
import com.scoophub.suto.dto.SutoActionResponse
import com.scoophub.suto.dto.SutoActionSummaryResponse
import com.scoophub.suto.repository.SutoActionQueryRepository
import com.scoophub.suto.vo.SutoActionQuery
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.json.JsonMapper
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** 응모 행동 기록 조회(오너 전용). 기간 from·to 는 한국 날짜로 양 끝을 포함하고, 없으면 그쪽은 제한이 없다 */
@Service
class SutoActionService(private val repository: SutoActionQueryRepository, private val json: JsonMapper) {

    @Transactional(readOnly = true)
    fun findActions(query: SutoActionQuery, from: LocalDate?, to: LocalDate?): List<SutoActionResponse> =
        repository.findActions(query.copy(since = startOf(from), until = endOf(to)), PAGE)
            .map { SutoActionResponse.from(it, json) }

    /** 응모한 이벤트를 최근 EVENT_DAYS 일치씩. before = 앞 쪽의 마지막 날짜(그보다 앞선 날만) */
    @Transactional(readOnly = true)
    fun findEvents(platform: String?, from: LocalDate?, to: LocalDate?, before: LocalDate?): SutoActionEventsResponse {
        val first = from ?: FIRST_DAY
        val last = to ?: LAST_DAY
        val rows = repository.findEvents(platform, first, last, before ?: LAST_DAY, EVENT_DAYS)
        val actions = repository.findActionsOf(rows.map { it.itemId })
            .groupBy({ it.itemId }, { SutoActionResponse.from(it, json) })
        return SutoActionEventsResponse.of(
            platforms = repository.countEventPlatforms(first, last),
            events = rows.map { SutoActionEventResponse.from(it, actions[it.itemId].orEmpty()) },
        )
    }

    @Transactional(readOnly = true)
    fun findSummary(from: LocalDate?, to: LocalDate?): SutoActionSummaryResponse = SutoActionSummaryResponse.from(
        types = repository.findTypes(),
        platforms = repository.findPlatforms(),
        counts = repository.countActions(startOf(from), endOf(to)),
    )

    private fun startOf(day: LocalDate?): Instant? = day?.atStartOfDay(SEOUL)?.toInstant()

    private fun endOf(day: LocalDate?): Instant? = startOf(day?.plusDays(1))

    companion object {
        /** 한 번에 주는 건수. 화면은 이보다 적게 오면 끝으로 본다(use-actions.ts PAGE) */
        const val PAGE = 50

        /** 이벤트별은 날짜 단위로 준다. 화면은 이보다 적은 날짜가 오면 끝으로 본다(use-actions.ts EVENT_DAYS) */
        const val EVENT_DAYS = 3
        private val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
        private val FIRST_DAY = LocalDate.of(1, 1, 1)
        private val LAST_DAY = LocalDate.of(9999, 12, 31)
    }
}
