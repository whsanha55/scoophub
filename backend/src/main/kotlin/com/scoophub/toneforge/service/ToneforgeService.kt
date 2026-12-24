package com.scoophub.toneforge.service

import com.scoophub.toneforge.dto.ToneforgeAnswerRequest
import com.scoophub.toneforge.dto.ToneforgeRoundResponse
import com.scoophub.toneforge.dto.ToneforgeSituationCreateRequest
import com.scoophub.toneforge.dto.ToneforgeSituationPatchRequest
import com.scoophub.toneforge.dto.ToneforgeSituationResponse
import com.scoophub.toneforge.dto.ToneforgeVersionResponse
import com.scoophub.toneforge.repository.ToneforgeQueryRepository
import org.springframework.dao.DuplicateKeyException
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Clock

@Service
class ToneforgeService(private val repository: ToneforgeQueryRepository, private val clock: Clock) {

    fun findAllSituations(): List<ToneforgeSituationResponse> =
        repository.findAllSituations().map { ToneforgeSituationResponse.from(it) }

    /** 상황에는 늘 버전이 있어야 하므로 v1 을 같은 트랜잭션에서 만든다 */
    @Transactional
    fun createSituation(request: ToneforgeSituationCreateRequest): ToneforgeSituationResponse {
        val name = validName(request.name)
        val id = uniqueName { repository.insertSituation(name, request.description.trim()) }
        repository.insertVersion(id, versionNo = 1, body = START_BODY, changeNote = START_NOTE)
        return getSituation(id)
    }

    @Transactional
    fun updateSituation(id: Long, request: ToneforgeSituationPatchRequest): ToneforgeSituationResponse {
        val name = request.name?.let { validName(it) }
        if (uniqueName { repository.updateSituation(id, name, request.description?.trim()) } ==
            0
        ) {
            throw situationNotFound()
        }
        return getSituation(id)
    }

    fun findVersions(situationId: Long): List<ToneforgeVersionResponse> {
        getSituation(situationId)
        return repository.findVersions(situationId).map { ToneforgeVersionResponse.from(it) }
    }

    fun findCurrentRounds(situationId: Long?): List<ToneforgeRoundResponse> {
        val rounds = repository.findCurrentRounds(situationId)
        val candidates = repository.findCandidates(rounds.map { it.id }).groupBy { it.roundId }
        return rounds.map { ToneforgeRoundResponse.from(it, candidates[it.id].orEmpty()) }
    }

    /** 카드 행을 먼저 바꿔 잠근다. 같은 카드를 동시에 저장해도 고른 후보와 직접 입력이 섞이지 않는다 */
    @Transactional
    fun changeAnswer(roundId: Long, request: ToneforgeAnswerRequest): ToneforgeRoundResponse {
        val customText = request.customText?.trim()?.ifEmpty { null }
        if (repository.updateAnswer(roundId, customText, request.memo, clock.instant()) == 0) throw roundNotFound()
        val ownIds = repository.findCandidates(listOf(roundId)).map { it.id }
        if (!ownIds.containsAll(request.candidateIds)) throw badRequest("이 카드의 후보가 아닙니다")
        repository.updatePicks(roundId, request.candidateIds)
        val round = repository.findRound(roundId) ?: throw roundNotFound()
        return ToneforgeRoundResponse.from(round, repository.findCandidates(listOf(roundId)))
    }

    private fun getSituation(id: Long) =
        ToneforgeSituationResponse.from(repository.findSituation(id) ?: throw situationNotFound())

    private fun validName(name: String) = name.trim().ifEmpty { throw badRequest("상황 이름을 입력하세요") }

    private fun <T> uniqueName(write: () -> T): T = try {
        write()
    } catch (_: DuplicateKeyException) {
        throw ResponseStatusException(HttpStatus.CONFLICT, "이미 있는 상황 이름입니다")
    }

    private fun situationNotFound() = ResponseStatusException(HttpStatus.NOT_FOUND, "상황을 찾을 수 없습니다")

    private fun roundNotFound() = ResponseStatusException(HttpStatus.NOT_FOUND, "카드를 찾을 수 없습니다")

    private fun badRequest(detail: String) = ResponseStatusException(HttpStatus.BAD_REQUEST, detail)

    companion object {
        /** 처음 두 상황의 v1(V63 마이그레이션)과 같은 본문 */
        private const val START_BODY = "말투를 정하지 말고 서로 다른 느낌으로 5개를 쓴다."
        private const val START_NOTE = "시작 버전"
    }
}
