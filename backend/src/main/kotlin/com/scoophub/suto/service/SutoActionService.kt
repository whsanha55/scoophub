package com.scoophub.suto.service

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

/** 응모 행동 기록 조회(오너 전용) */
@Service
class SutoActionService(
    private val repository: SutoActionQueryRepository,
    private val json: JsonMapper,
    private val clock: Clock,
) {

    /** hours 가 있으면 최근 그 시간 안에 한 행동만 */
    @Transactional(readOnly = true)
    fun findActions(query: SutoActionQuery, hours: Long?): List<SutoActionResponse> {
        if (hours != null && hours !in 1..MAX_HOURS) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "기간은 1~${MAX_HOURS}시간이어야 합니다")
        }
        val since = hours?.let { clock.instant() - Duration.ofHours(it) }
        return repository.findActions(query.copy(since = since), PAGE).map { SutoActionResponse.from(it, json) }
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
        private const val SUMMARY_HOURS = 24L
        private const val MAX_HOURS = 24L * 366
    }
}
