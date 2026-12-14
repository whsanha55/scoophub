package com.scoophub.home.service

import com.scoophub.home.dto.HomeCandidateRequest
import com.scoophub.home.dto.HomeDestinationRequest
import com.scoophub.home.dto.HomeNoteRequest
import com.scoophub.home.dto.HomeSettingsRequest
import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.entity.HomeNoteEntity
import com.scoophub.home.repository.HomeCandidateRepository
import com.scoophub.home.repository.HomeDestinationRepository
import com.scoophub.home.repository.HomeLegSampleCommandRepository
import com.scoophub.home.repository.HomeLegStatQueryRepository
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_CAR
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_TRANSIT
import com.scoophub.home.repository.HomeNoteQueryRepository
import com.scoophub.home.repository.HomeNoteRepository
import com.scoophub.home.vo.HomeCandidateChange
import com.scoophub.home.vo.HomeDestinationChange
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomeLegStatView
import com.scoophub.home.vo.HomeNoteDetail
import com.scoophub.home.vo.HomeNoteSummary
import com.scoophub.home.vo.HomeSettings
import org.springframework.data.domain.Sort
import org.springframework.data.repository.findByIdOrNull
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.json.JsonMapper
import tools.jackson.databind.node.ObjectNode
import java.time.Clock
import java.time.LocalTime

/**
 * 비교 노트 관리 — 노트·목적지·후보지 CRUD 와 입력 검증.
 * 위치·수단이 바뀌면 그 구간의 표본을 지운다(다른 장소의 값이 된다). 자차 예측 갱신은 카카오 호출이라
 * 트랜잭션 밖에서 해야 하므로 이곳에서 하지 않고 바꿀 대상만 알려준다(HomeNoteFacade)
 */
@Service
class HomeNoteService(
    private val noteRepository: HomeNoteRepository,
    private val destinationRepository: HomeDestinationRepository,
    private val candidateRepository: HomeCandidateRepository,
    private val noteQueryRepository: HomeNoteQueryRepository,
    private val statQueryRepository: HomeLegStatQueryRepository,
    private val sampleCommandRepository: HomeLegSampleCommandRepository,
    private val jsonMapper: JsonMapper,
    private val clock: Clock,
) {
    // ── 노트 ──────────────────────────────────────────────────────────────

    fun findAll(): List<HomeNoteSummary> {
        val notes = noteRepository.findAll(Sort.by(Sort.Direction.DESC, "id"))
        val noteIds = notes.mapNotNull { it.id }
        val destinations = noteQueryRepository.countDestinationsByNoteId(noteIds)
        val candidates = noteQueryRepository.countCandidatesByNoteId(noteIds)
        return notes.map { note ->
            val id = note.id
            HomeNoteSummary(
                note = note,
                destinationCount = destinations[id] ?: 0,
                candidateCount = candidates[id] ?: 0,
            )
        }
    }

    /** 노트 한 건의 목록 항목 — 등록·변경 뒤 응답에 쓴다 */
    fun findSummary(noteId: Long): HomeNoteSummary {
        val note = getNote(noteId)
        val noteIds = listOf(noteId)
        return HomeNoteSummary(
            note = note,
            destinationCount = noteQueryRepository.countDestinationsByNoteId(noteIds)[noteId] ?: 0,
            candidateCount = noteQueryRepository.countCandidatesByNoteId(noteIds)[noteId] ?: 0,
        )
    }

    @Transactional
    fun create(request: HomeNoteRequest): HomeNoteEntity {
        val weights = validWeights(
            time = request.weightTime ?: DEFAULT_WEIGHT_TIME,
            cost = request.weightCost ?: DEFAULT_WEIGHT_COST,
            home = request.weightHome ?: DEFAULT_WEIGHT_HOME,
        )
        return noteRepository.save(
            HomeNoteEntity(
                title = requireText(request.title, "제목은 1~100자로 입력해주세요", MAX_TITLE_LENGTH),
                weightTime = weights.time,
                weightCost = weights.cost,
                weightHome = weights.home,
                budgetMonthlyWan = request.budgetMonthlyWan?.also(::requireNonNegative),
                settings = mergeSettings(null, request.settings),
            ),
        )
    }

    /** 노트를 연 시각(last_opened_at)을 지금으로 갱신한다 — 측정 잡은 최근 14일 안에 연 노트만 잰다 */
    @Transactional
    fun getDetail(noteId: Long): HomeNoteDetail {
        val note = getNote(noteId)
        note.markOpened(clock.instant())
        return HomeNoteDetail(
            note = note,
            destinations = destinationRepository.findByNoteIdOrderById(noteId),
            candidates = candidateRepository.findByNoteIdOrderById(noteId),
            stats = findLegStats(noteId),
        )
    }

    @Transactional
    fun patch(noteId: Long, request: HomeNoteRequest): HomeNoteEntity {
        val note = getNote(noteId)
        val weights = validWeights(
            time = request.weightTime ?: note.weightTime,
            cost = request.weightCost ?: note.weightCost,
            home = request.weightHome ?: note.weightHome,
        )
        note.change(
            title = request.title?.let { requireText(it, "제목은 1~100자로 입력해주세요", MAX_TITLE_LENGTH) } ?: note.title,
            weightTime = weights.time,
            weightCost = weights.cost,
            weightHome = weights.home,
            budgetMonthlyWan = request.budgetMonthlyWan?.also(::requireNonNegative) ?: note.budgetMonthlyWan,
            settings = mergeSettings(note.settings as? ObjectNode, request.settings),
        )
        return note
    }

    /** 목적지·후보지·표본은 FK ON DELETE CASCADE 로 함께 지워진다 */
    @Transactional
    fun delete(noteId: Long) {
        noteRepository.delete(getNote(noteId))
        noteRepository.flush()
    }

    /** 구간별 통계만 따로 — 노트를 열지 않으므로 last_opened_at 은 갱신하지 않는다 */
    fun findStats(noteId: Long): List<HomeLegStatView> {
        getNote(noteId)
        return findLegStats(noteId)
    }

    private fun getNote(noteId: Long): HomeNoteEntity =
        noteRepository.findByIdOrNull(noteId) ?: notFound(NOTE_NOT_FOUND)

    private fun findLegStats(noteId: Long): List<HomeLegStatView> {
        val destinations = destinationRepository.findByNoteIdOrderById(noteId).filter { it.enabled }
        val modes = destinations.associate { requireNotNull(it.id) to it.mode }
        return statQueryRepository.findTransitStats(noteId, HomeKst.today(clock)).map { row ->
            val mode = modes[row.destinationId] ?: MODE_TRANSIT
            HomeLegStatView(
                candidateId = row.candidateId,
                destinationId = row.destinationId,
                mode = mode,
                transit = row,
                // 자차 구간은 대중교통 통계가 비어 있고 최신 예측 하나만 보인다 (구간마다 한 번씩 본다)
                prediction = if (mode ==
                    MODE_CAR
                ) {
                    statQueryRepository.findLatestPrediction(row.candidateId, row.destinationId)
                } else {
                    null
                },
            )
        }
    }

    private fun validWeights(time: Double, cost: Double, home: Double): Weights {
        if (time !in WEIGHT_RANGE || cost !in WEIGHT_RANGE || home !in WEIGHT_RANGE) {
            badRequest("가중치는 0~1 사이의 값이어야 합니다")
        }
        val sum = time + cost + home
        if (sum <= 0.0) {
            badRequest("가중치의 합은 0보다 커야 합니다")
        }
        return Weights(time = time, cost = cost, home = home)
    }

    /** 바꾼 키만 저장한다 — 없는 키의 유효값은 기본값이다 (HomeSettings.from) */
    private fun mergeSettings(base: ObjectNode?, request: HomeSettingsRequest?): ObjectNode {
        val merged = jsonMapper.createObjectNode()
        base?.let { merged.setAll(it) }
        request?.fuelEfficiency?.also {
            if (it <=
                0.0
            ) {
                badRequest("연비는 0보다 커야 합니다")
            }
        }?.let { merged.put(HomeSettings.KEY_FUEL_EFFICIENCY, it) }
        request?.fuelPrice?.also(::requireNonNegative)?.let { merged.put(HomeSettings.KEY_FUEL_PRICE, it) }
        request?.conversionRate?.also(::requireNonNegative)?.let { merged.put(HomeSettings.KEY_CONVERSION_RATE, it) }
        return merged
    }

    // ── 목적지 ────────────────────────────────────────────────────────────

    @Transactional
    fun addDestination(noteId: Long, request: HomeDestinationRequest): HomeDestinationChange {
        getNote(noteId)
        val values = destinationValues(request, current = null)
        val destination = destinationRepository.save(
            HomeDestinationEntity(
                noteId = noteId,
                name = values.name,
                placeName = values.placeName,
                address = values.address,
                lat = values.lat,
                lng = values.lng,
                visitsPerWeek = values.visitsPerWeek,
                arriveTime = values.arriveTime,
                maxMinutes = values.maxMinutes,
                mode = values.mode,
                parkingWon = values.parkingWon,
                enabled = values.enabled,
                sortOrder = values.sortOrder,
            ),
        )
        return HomeDestinationChange(destination, carPredictionStale = destination.mode == MODE_CAR)
    }

    @Transactional
    fun patchDestination(noteId: Long, destinationId: Long, request: HomeDestinationRequest): HomeDestinationChange {
        val destination =
            destinationRepository.findByIdAndNoteId(destinationId, noteId) ?: notFound(DESTINATION_NOT_FOUND)
        val values = destinationValues(request, destination)
        val changes = destination.change(
            name = values.name,
            placeName = values.placeName,
            address = values.address,
            lat = values.lat,
            lng = values.lng,
            visitsPerWeek = values.visitsPerWeek,
            arriveTime = values.arriveTime,
            maxMinutes = values.maxMinutes,
            mode = values.mode,
            parkingWon = values.parkingWon,
            enabled = values.enabled,
            sortOrder = values.sortOrder,
        )
        // 좌표가 바뀌면 다른 장소의 값이 되고, 수단이 바뀌면 다른 측정이 된다 — 구간의 표본을 지운다
        if (changes.location || changes.mode) {
            sampleCommandRepository.deleteByDestinationId(destinationId)
        }
        return HomeDestinationChange(
            destination,
            carPredictionStale =
            changes.predictionStale && destination.mode == MODE_CAR,
        )
    }

    @Transactional
    fun deleteDestination(noteId: Long, destinationId: Long) {
        destinationRepository.delete(
            destinationRepository.findByIdAndNoteId(destinationId, noteId) ?: notFound(DESTINATION_NOT_FOUND),
        )
        destinationRepository.flush()
    }

    /** 등록은 생략한 값을 기본값으로, 변경은 생략한 값을 현재 값으로 채운 뒤 통째로 검증한다 */
    private fun destinationValues(request: HomeDestinationRequest, current: HomeDestinationEntity?): DestinationValues {
        val mode = request.mode ?: current?.mode ?: MODE_TRANSIT
        if (mode != MODE_TRANSIT && mode != MODE_CAR) {
            badRequest("이동 수단은 TRANSIT 또는 CAR 이어야 합니다")
        }
        return DestinationValues(
            name = requireText(request.name ?: current?.name, "이름은 1~100자로 입력해주세요", MAX_NAME_LENGTH),
            placeName = requireMaxLength(
                request.placeName ?: current?.placeName.orEmpty(),
                MAX_PLACE_LENGTH,
                "장소명은 200자 이내로 입력해주세요",
            ),
            address = requireMaxLength(
                request.address ?: current?.address.orEmpty(),
                MAX_PLACE_LENGTH,
                "주소는 200자 이내로 입력해주세요",
            ),
            lat = requireCoordinate(request.lat ?: current?.lat, LAT_RANGE, "위도는 33~39 사이여야 합니다"),
            lng = requireCoordinate(request.lng ?: current?.lng, LNG_RANGE, "경도는 124~133 사이여야 합니다"),
            visitsPerWeek = requireInRange(
                request.visitsPerWeek ?: current?.visitsPerWeek ?: DEFAULT_VISITS_PER_WEEK,
                VISITS_RANGE,
                "주당 방문 횟수는 1~7 사이여야 합니다",
            ),
            arriveTime = request.arriveTime ?: current?.arriveTime ?: badRequest("도착 시각을 입력해주세요"),
            maxMinutes = request.maxMinutes?.also(::requireNonNegative) ?: current?.maxMinutes,
            mode = mode,
            parkingWon = request.parkingWon?.also(::requireNonNegative) ?: current?.parkingWon,
            enabled = request.enabled ?: current?.enabled ?: true,
            sortOrder = request.sortOrder ?: current?.sortOrder ?: 0,
        )
    }

    // ── 후보지 ────────────────────────────────────────────────────────────

    @Transactional
    fun addCandidate(noteId: Long, request: HomeCandidateRequest): HomeCandidateChange {
        getNote(noteId)
        val values = candidateValues(request, current = null)
        val candidate = candidateRepository.save(
            HomeCandidateEntity(
                noteId = noteId,
                name = values.name,
                kind = values.kind,
                placeName = values.placeName,
                address = values.address,
                lat = values.lat,
                lng = values.lng,
                depositWan = values.depositWan,
                rentWan = values.rentWan,
                feeWan = values.feeWan,
                homeScore = values.homeScore,
                memo = values.memo,
                sortOrder = values.sortOrder,
            ),
        )
        // 새 후보지의 자차 구간은 아직 예측이 없다 — 노트에 자차 목적지가 있으면 받는다 (기획서 5.7절)
        return HomeCandidateChange(candidate, carPredictionStale = true)
    }

    @Transactional
    fun patchCandidate(noteId: Long, candidateId: Long, request: HomeCandidateRequest): HomeCandidateChange {
        val candidate = candidateRepository.findByIdAndNoteId(candidateId, noteId) ?: notFound(CANDIDATE_NOT_FOUND)
        val values = candidateValues(request, candidate)
        val locationChanged = candidate.change(
            name = values.name,
            kind = values.kind,
            placeName = values.placeName,
            address = values.address,
            lat = values.lat,
            lng = values.lng,
            depositWan = values.depositWan,
            rentWan = values.rentWan,
            feeWan = values.feeWan,
            homeScore = values.homeScore,
            memo = values.memo,
            sortOrder = values.sortOrder,
        )
        if (locationChanged) {
            sampleCommandRepository.deleteByCandidateId(candidateId)
        }
        return HomeCandidateChange(candidate, carPredictionStale = locationChanged)
    }

    @Transactional
    fun deleteCandidate(noteId: Long, candidateId: Long) {
        candidateRepository.delete(
            candidateRepository.findByIdAndNoteId(candidateId, noteId) ?: notFound(CANDIDATE_NOT_FOUND),
        )
        candidateRepository.flush()
    }

    private fun candidateValues(request: HomeCandidateRequest, current: HomeCandidateEntity?): CandidateValues =
        CandidateValues(
            name = requireText(request.name ?: current?.name, "이름은 1~100자로 입력해주세요", MAX_NAME_LENGTH),
            kind = request.kind?.name ?: current?.kind ?: badRequest("종류를 선택해주세요"),
            placeName = requireMaxLength(
                request.placeName ?: current?.placeName.orEmpty(),
                MAX_PLACE_LENGTH,
                "장소명은 200자 이내로 입력해주세요",
            ),
            address = requireMaxLength(
                request.address ?: current?.address.orEmpty(),
                MAX_PLACE_LENGTH,
                "주소는 200자 이내로 입력해주세요",
            ),
            lat = requireCoordinate(request.lat ?: current?.lat, LAT_RANGE, "위도는 33~39 사이여야 합니다"),
            lng = requireCoordinate(request.lng ?: current?.lng, LNG_RANGE, "경도는 124~133 사이여야 합니다"),
            depositWan = (
                request.depositWan ?: current?.depositWan ?: badRequest(
                    "보증금을 입력해주세요",
                )
                ).also(::requireNonNegative),
            rentWan = (request.rentWan ?: current?.rentWan ?: badRequest("월세를 입력해주세요")).also(::requireNonNegative),
            feeWan = (request.feeWan ?: current?.feeWan ?: 0).also(::requireNonNegative),
            homeScore = request.homeScore
                ?.also { if (it !in HOME_SCORE_RANGE) badRequest("주거 점수는 0~5 사이여야 합니다") }
                ?: current?.homeScore,
            memo = requireMaxLength(request.memo ?: current?.memo.orEmpty(), MAX_MEMO_LENGTH, "메모는 2000자 이내로 입력해주세요"),
            sortOrder = request.sortOrder ?: current?.sortOrder ?: 0,
        )

    // ── 검증 ──────────────────────────────────────────────────────────────

    private data class Weights(val time: Double, val cost: Double, val home: Double)

    private data class DestinationValues(
        val name: String,
        val placeName: String,
        val address: String,
        val lat: Double,
        val lng: Double,
        val visitsPerWeek: Int,
        val arriveTime: LocalTime,
        val maxMinutes: Int?,
        val mode: String,
        val parkingWon: Int?,
        val enabled: Boolean,
        val sortOrder: Int,
    )

    private data class CandidateValues(
        val name: String,
        val kind: String,
        val placeName: String,
        val address: String,
        val lat: Double,
        val lng: Double,
        val depositWan: Int,
        val rentWan: Int,
        val feeWan: Int,
        val homeScore: Double?,
        val memo: String,
        val sortOrder: Int,
    )

    private fun requireText(value: String?, message: String, maxLength: Int): String {
        val trimmed = value?.trim().orEmpty()
        if (trimmed.isEmpty() || trimmed.length > maxLength) {
            badRequest(message)
        }
        return trimmed
    }

    private fun requireMaxLength(value: String, maxLength: Int, message: String): String {
        if (value.length > maxLength) {
            badRequest(message)
        }
        return value
    }

    private fun <T : Comparable<T>> requireCoordinate(value: T?, range: ClosedRange<T>, message: String): T {
        if (value == null || value !in range) {
            badRequest(message)
        }
        return requireNotNull(value)
    }

    private fun requireInRange(value: Int, range: IntRange, message: String): Int {
        if (value !in range) {
            badRequest(message)
        }
        return value
    }

    private fun requireNonNegative(value: Int): Int {
        if (value < 0) {
            badRequest("값은 0 이상이어야 합니다")
        }
        return value
    }

    private fun requireNonNegative(value: Double): Double {
        if (value < 0.0 || value.isNaN()) {
            badRequest("값은 0 이상이어야 합니다")
        }
        return value
    }

    private fun badRequest(message: String): Nothing = throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)

    private fun notFound(message: String): Nothing = throw ResponseStatusException(HttpStatus.NOT_FOUND, message)

    companion object {
        private const val MAX_TITLE_LENGTH = 100
        private const val MAX_NAME_LENGTH = 100
        private const val MAX_PLACE_LENGTH = 200
        private const val MAX_MEMO_LENGTH = 2000

        /** 엔티티 생성자의 기본값과 같다 — 등록 요청에서 생략한 값에 쓴다 */
        private const val DEFAULT_WEIGHT_TIME = 0.4
        private const val DEFAULT_WEIGHT_COST = 0.4
        private const val DEFAULT_WEIGHT_HOME = 0.2
        private const val DEFAULT_VISITS_PER_WEEK = 5

        private val WEIGHT_RANGE = 0.0..1.0
        private val HOME_SCORE_RANGE = 0.0..5.0
        private val LAT_RANGE = 33.0..39.0
        private val LNG_RANGE = 124.0..133.0
        private val VISITS_RANGE = 1..7

        private const val NOTE_NOT_FOUND = "노트를 찾을 수 없습니다"
        private const val DESTINATION_NOT_FOUND = "목적지를 찾을 수 없습니다"
        private const val CANDIDATE_NOT_FOUND = "후보지를 찾을 수 없습니다"
    }
}
