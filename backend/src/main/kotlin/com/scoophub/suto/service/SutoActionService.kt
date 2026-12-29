package com.scoophub.suto.service

import com.scoophub.suto.dto.SutoActionEventResponse
import com.scoophub.suto.dto.SutoActionEventsResponse
import com.scoophub.suto.dto.SutoActionResponse
import com.scoophub.suto.dto.SutoActionSummaryResponse
import com.scoophub.suto.repository.SutoActionQueryRepository
import com.scoophub.suto.vo.SutoActionQuery
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate

/** 응모 행동 기록 조회(오너 전용) */
@Service
class SutoActionService(
    private val repository: SutoActionQueryRepository,
    private val json: JsonMapper,
    private val clock: Clock,
) {

    /** hours 가 있으면 최근 그 시간 안에 한 행동만 */
    @Transactional(readOnly = true)
    fun findActions(query: SutoActionQuery, hours: Long?): List<SutoActionResponse> =
        repository.findActions(query.copy(since = sinceOf(hours)), PAGE)
            .map { SutoActionResponse.from(it, json) }

    /** 응모한 이벤트를 최근 EVENT_DAYS 일치씩. before = 앞 쪽의 마지막 날짜(그보다 앞선 날만) */
    @Transactional(readOnly = true)
    fun findEvents(platform: String?, hours: Long?, before: LocalDate?): SutoActionEventsResponse {
        val since = sinceOf(hours) ?: Instant.EPOCH
        val rows = repository.findEvents(platform, since, before ?: LAST_DAY, EVENT_DAYS)
        val actions = repository.findActionsOf(rows.map { it.itemId })
            .groupBy({ it.itemId }, { SutoActionResponse.from(it, json) })
        return SutoActionEventsResponse.of(
            total = repository.countEvents(since),
            platforms = repository.countEventPlatforms(since),
            events = rows.map { SutoActionEventResponse.from(it, actions[it.itemId].orEmpty()) },
        )
    }

    private fun sinceOf(hours: Long?): Instant? {
        if (hours != null && hours !in 1..MAX_HOURS) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "기간은 1~${MAX_HOURS}시간이어야 합니다")
        }
        return hours?.let { clock.instant() - Duration.ofHours(it) }
    }

    @Transactional(readOnly = true)
    fun findSummary(): SutoActionSummaryResponse = SutoActionSummaryResponse.from(
        types = repository.findTypes(),
        platforms = repository.findPlatforms(),
        counts = repository.countSince(clock.instant() - Duration.ofHours(SUMMARY_HOURS)),
    )

    companion object {
        /** 한 번에 주는 건수. 화면은 이보다 적게 오면 끝으로 본다(use-actions.ts PAGE) */
        const val PAGE = 50

        /** 이벤트별은 날짜 단위로 준다. 화면은 이보다 적은 날짜가 오면 끝으로 본다(use-actions.ts EVENT_DAYS) */
        const val EVENT_DAYS = 3
        private val LAST_DAY = LocalDate.of(9999, 12, 31)
        private const val SUMMARY_HOURS = 24L
        private const val MAX_HOURS = 24L * 366
    }
}
