package com.scoophub.home.facade

import com.scoophub.home.dto.HomeCandidateRequest
import com.scoophub.home.dto.HomeDestinationRequest
import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.service.HomeLegMeasureService
import com.scoophub.home.service.HomeNoteService
import com.scoophub.home.vo.HomeCandidateChange
import com.scoophub.home.vo.HomeDestinationChange
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

/**
 * 목적지·후보지 등록·변경 뒤 자차 구간의 예측을 다시 받는다 (기획서 5.7절 — 구간을 만들거나 위치·도착 시각을 바꿀 때).
 * 변경은 HomeNoteService 의 트랜잭션으로 끝내고, 카카오 호출은 그 뒤 트랜잭션 밖에서 한다 (spring.md 5절).
 * 예측에 실패해도 변경은 유지되고 그 구간은 예측 없음으로 남는다 — 다음 "지금 측정"이 다시 받는다
 */
@Component
class HomeNoteFacade(private val noteService: HomeNoteService, private val measureService: HomeLegMeasureService) {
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
        if (change.carPredictionStale) {
            quietly {
                measureService.predictCarLegsOfDestination(
                    change.destination.noteId,
                    requireNotNull(change.destination.id),
                )
            }
        }
        return change.destination
    }

    private fun applyCandidateChange(change: HomeCandidateChange): HomeCandidateEntity {
        if (change.carPredictionStale) {
            quietly {
                measureService.predictCarLegsOfCandidate(change.candidate.noteId, requireNotNull(change.candidate.id))
            }
        }
        return change.candidate
    }

    /** 측정 서비스는 카카오 실패를 결과로 돌려주므로 여기까지 오는 건 저장 실패 같은 뜻밖의 예외다 — 원인 타입만 남긴다 */
    private fun quietly(refresh: () -> Unit) {
        try {
            refresh()
        } catch (e: Exception) {
            log.warn { "home car prediction refresh failed after note change. reason=${e.javaClass.simpleName}" }
        }
    }
}
