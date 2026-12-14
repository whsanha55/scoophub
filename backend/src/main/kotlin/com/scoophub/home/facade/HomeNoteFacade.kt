package com.scoophub.home.facade

import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.home.config.HomeRefreshConfig
import com.scoophub.home.config.HomeRefreshRunner
import com.scoophub.home.dto.HomeCandidateRequest
import com.scoophub.home.dto.HomeDestinationRequest
import com.scoophub.home.dto.HomePlaceResponse
import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.service.HomeLegMeasureService
import com.scoophub.home.service.HomeNoteService
import com.scoophub.home.vo.HomeCandidateChange
import com.scoophub.home.vo.HomeDestinationChange
import com.scoophub.home.vo.HomeMeasureResult
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.web.server.ResponseStatusException

private val log = KotlinLogging.logger {}

/**
 * 컨트롤러 뒤에서 카카오를 부르는 작업 — 장소 검색과, 목적지·후보지 등록·변경 뒤 영향 받는 구간 갱신 (기획서 4.1-3).
 *
 * 장소 검색은 [searchPlaces] 하나다: 검색어 길이를 검증하고 카카오 실패를 502 로 바꾼다. 컨트롤러는 결과를 감쌀 뿐이다.
 *
 * 구간 갱신은 다음과 같다.
 * 변경은 HomeNoteService 의 트랜잭션으로 끝내고, 측정은 그 뒤 트랜잭션 밖에서 한다 (spring.md 5절).
 * 측정은 요청 스레드에서 하지 않고 [HomeRefreshConfig] 의 실행기에 넘겨 요청은 바로 돌아간다 — 자차 구간 하나가 최대 10 회를 부르는 등
 * 카카오 호출이 수 초씩 걸릴 수 있어서다. 측정에 실패해도 변경은 유지되고 그 구간은 값 없음으로 남는다 — 다음 "지금 측정"이 다시 잰다
 */
@Component
class HomeNoteFacade(
    private val localClient: KakaoLocalClient,
    private val noteService: HomeNoteService,
    private val measureService: HomeLegMeasureService,
    @Qualifier(BEAN_NAME) private val refreshExecutor: HomeRefreshRunner,
) {
    /** 장소 검색 — 2자 미만은 400, 카카오 실패는 502. 검색어는 앞뒤 공백을 덜고 카카오에 넘긴다 */
    fun searchPlaces(query: String): List<HomePlaceResponse> {
        val keyword = query.trim()
        if (keyword.length < MIN_QUERY_LENGTH) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, SHORT_QUERY_MESSAGE)
        }
        val places = try {
            localClient.searchPlaces(keyword)
        } catch (e: KakaoApiException) {
            // 예외 메시지 대신 타입만 — 요청 주소에 검색어가 들어 있다
            log.warn { "home place search failed. reason=${e.javaClass.simpleName}, status=${e.statusCode}" }
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, PLACE_SEARCH_FAILED_MESSAGE)
        }
        return places.map { HomePlaceResponse.from(it) }
    }

    fun addDestination(noteId: Long, request: HomeDestinationRequest): HomeDestinationEntity =
        applyDestinationChange(noteService.addDestination(noteId, request))

    fun patchDestination(
        noteId: Long,
        destinationId: Long,
        request: HomeDestinationRequest,
        present: Set<String>,
    ): HomeDestinationEntity =
        applyDestinationChange(noteService.patchDestination(noteId, destinationId, request, present))

    fun addCandidate(noteId: Long, request: HomeCandidateRequest): HomeCandidateEntity =
        applyCandidateChange(noteService.addCandidate(noteId, request))

    fun patchCandidate(
        noteId: Long,
        candidateId: Long,
        request: HomeCandidateRequest,
        present: Set<String>,
    ): HomeCandidateEntity = applyCandidateChange(noteService.patchCandidate(noteId, candidateId, request, present))

    private fun applyDestinationChange(change: HomeDestinationChange): HomeDestinationEntity {
        val destination = change.destination
        val destinationId = requireNotNull(destination.id)
        if (change.refreshNeeded) {
            submitRefresh("noteId=${destination.noteId}, destinationId=$destinationId") {
                measureService.refreshLegsOfDestination(destination.noteId, destinationId)
            }
        }
        return destination
    }

    private fun applyCandidateChange(change: HomeCandidateChange): HomeCandidateEntity {
        val candidate = change.candidate
        val candidateId = requireNotNull(candidate.id)
        if (change.refreshNeeded) {
            submitRefresh("noteId=${candidate.noteId}, candidateId=$candidateId") {
                measureService.refreshLegsOfCandidate(candidate.noteId, candidateId)
            }
        }
        return candidate
    }

    /**
     * 갱신을 실행기에 넘기고 바로 돌아온다. 카카오 실패는 결과로 돌아오므로 건수만 경고로 남기고,
     * 그 밖의 예외(저장 실패 등)는 스택과 함께 ERROR 로 남긴다 — 비동기 스레드라 요청으로는 번지지 않는다. 로그에는 구간 id 만 넣는다
     */
    private fun submitRefresh(subject: String, refresh: () -> List<HomeMeasureResult>) {
        refreshExecutor.execute(RefreshTask(subject, refresh))
    }

    /** [toString] 은 로그용 식별자(id)뿐이다 — 실행기가 거절하면 HomeRefreshConfig 의 거절 핸들러가 이 값을 남긴다 */
    private class RefreshTask(val subject: String, val refresh: () -> List<HomeMeasureResult>) : Runnable {
        override fun run() {
            val results = try {
                refresh()
            } catch (e: Exception) {
                log.error(e) { "home leg refresh failed. $subject" }
                return
            }
            val failed = results.count { it is HomeMeasureResult.Failure }
            if (failed > 0) {
                log.warn {
                    "home leg refresh finished with failures. $subject, refreshed=${results.size}, failed=$failed"
                }
            }
        }

        override fun toString(): String = subject
    }

    companion object {
        /** 실행기 빈 이름 — 테스트가 같은 이름의 목으로 바꿔 갱신을 동기적으로 돌린다 */
        const val BEAN_NAME = "homeRefreshExecutor"

        private const val MIN_QUERY_LENGTH = 2
        private const val SHORT_QUERY_MESSAGE = "검색어는 2자 이상 입력해주세요"
        private const val PLACE_SEARCH_FAILED_MESSAGE = "장소 검색에 실패했습니다"
    }
}
