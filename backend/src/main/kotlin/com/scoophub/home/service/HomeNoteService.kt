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
 * 등록은 생략한 값을 기본값으로 채우고, 변경은 본문에 있는 키([PatchKey])만 본다 — null 을 보내면 지우고(없을 수 없는 값은 400),
 * 보내지 않은 키는 그대로 둔다. 위치·수단이 바뀌면 그 구간의 표본을 지운다(다른 장소의 값이 된다).
 * 측정 갱신은 카카오 호출이라 트랜잭션 밖에서 해야 하므로 여기서 하지 않고 바꿀 대상만 알려준다(HomeNoteFacade)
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
                settings = initialSettings(request.settings),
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

    /**
     * 변경 — [present] 에 있는 키만 바꾼다: 값이 있으면 검증해 넣고 null 이면 지운다(예산). 없을 수 없는 값(제목·가중치)의 null 은 400.
     * 보내지 않은 키는 그대로다. 설정은 "settings.<키>" 가 있는 키만 본다
     */
    @Transactional
    fun patch(noteId: Long, request: HomeNoteRequest, present: Set<String>): HomeNoteEntity {
        val note = getNote(noteId)
        val weights = validWeights(
            time =
            pick(PatchKey.WEIGHT_TIME, request.weightTime, note.weightTime, present)
                ?: badRequest(WEIGHT_RANGE_MESSAGE),
            cost =
            pick(PatchKey.WEIGHT_COST, request.weightCost, note.weightCost, present)
                ?: badRequest(WEIGHT_RANGE_MESSAGE),
            home =
            pick(PatchKey.WEIGHT_HOME, request.weightHome, note.weightHome, present)
                ?: badRequest(WEIGHT_RANGE_MESSAGE),
        )
        note.change(
            title = requireText(
                pick(PatchKey.TITLE, request.title, note.title, present),
                "제목은 1~100자로 입력해주세요",
                MAX_TITLE_LENGTH,
            ),
            weightTime = weights.time,
            weightCost = weights.cost,
            weightHome = weights.home,
            budgetMonthlyWan = pick(
                PatchKey.BUDGET_MONTHLY_WAN,
                request.budgetMonthlyWan,
                note.budgetMonthlyWan,
                present,
            )
                ?.also(::requireNonNegative),
            settings = mergedSettings(note.settings as? ObjectNode, request.settings, present),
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
        // 자차 구간은 대중교통 통계가 비어 있고 최신 예측 하나만 보인다 — 노트의 예측을 한 번에 받아 구간으로 찾는다
        val predictions = statQueryRepository.findLatestPredictions(noteId).associateBy {
            it.candidateId to
                it.destinationId
        }
        return statQueryRepository.findTransitStats(noteId, HomeKst.today(clock)).map { row ->
            val mode = modes[row.destinationId] ?: MODE_TRANSIT
            HomeLegStatView(
                candidateId = row.candidateId,
                destinationId = row.destinationId,
                mode = mode,
                transit = row,
                prediction = if (mode ==
                    MODE_CAR
                ) {
                    predictions[row.candidateId to row.destinationId]?.prediction
                } else {
                    null
                },
            )
        }
    }

    private fun validWeights(time: Double, cost: Double, home: Double): Weights {
        if (time !in WEIGHT_RANGE || cost !in WEIGHT_RANGE || home !in WEIGHT_RANGE) {
            badRequest(WEIGHT_RANGE_MESSAGE)
        }
        val sum = time + cost + home
        if (sum <= 0.0) {
            badRequest("가중치의 합은 0보다 커야 합니다")
        }
        return Weights(time = time, cost = cost, home = home)
    }

    /** 등록 — 보낸 설정 중 값이 있는 키만 저장한다. 없는 키의 유효값은 기본값이다 (HomeSettings.from) */
    private fun initialSettings(request: HomeSettingsRequest?): ObjectNode = jsonMapper.createObjectNode().apply {
        request?.fuelEfficiency?.also { requirePositive(it) }?.let { put(HomeSettings.KEY_FUEL_EFFICIENCY, it) }
        request?.fuelPrice?.also { requireNonNegative(it) }?.let { put(HomeSettings.KEY_FUEL_PRICE, it) }
        request?.conversionRate?.also { requireNonNegative(it) }?.let { put(HomeSettings.KEY_CONVERSION_RATE, it) }
    }

    /**
     * 변경 — 본문에 "settings.<키>" 가 있는 키만 본다: 값이 있으면 검증해 넣고 null 이면 지운다(그 키는 기본값으로 돌아간다).
     * settings 자체가 null 이면 모두 지운다. 보내지 않은 키는 그대로다
     */
    private fun mergedSettings(base: ObjectNode?, request: HomeSettingsRequest?, present: Set<String>): ObjectNode {
        val merged = jsonMapper.createObjectNode()
        base?.let { merged.setAll(it) }
        if (PatchKey.SETTINGS !in present) {
            return merged
        }
        if (request == null) {
            return merged.removeAll()
        }
        merged.mergeSetting(present, HomeSettings.KEY_FUEL_EFFICIENCY, request.fuelEfficiency) { requirePositive(it) }
        merged.mergeSetting(present, HomeSettings.KEY_FUEL_PRICE, request.fuelPrice) { requireNonNegative(it) }
        merged.mergeSetting(present, HomeSettings.KEY_CONVERSION_RATE, request.conversionRate) {
            requireNonNegative(it)
        }
        return merged
    }

    /** [present] 에 "settings.<키>" 가 있을 때만 본다 — null 이면 지우고 값이면 검증해 넣는다 */
    private fun ObjectNode.mergeSetting(
        present: Set<String>,
        key: String,
        value: Double?,
        validate: (Double) -> Double,
    ) {
        if (PatchKey.SETTINGS_KEY_PREFIX + key !in present) {
            return
        }
        if (value == null) {
            remove(key)
        } else {
            put(key, validate(value))
        }
    }

    private fun ObjectNode.mergeSetting(present: Set<String>, key: String, value: Int?, validate: (Int) -> Int) {
        if (PatchKey.SETTINGS_KEY_PREFIX + key !in present) {
            return
        }
        if (value == null) {
            remove(key)
        } else {
            put(key, validate(value))
        }
    }

    // ── 목적지 ────────────────────────────────────────────────────────────

    @Transactional
    fun addDestination(noteId: Long, request: HomeDestinationRequest): HomeDestinationChange {
        getNote(noteId)
        val values = destinationValues(request, current = null, present = emptySet())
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
        // 새 목적지의 구간은 아직 측정이 없다 — 후보지마다 수단에 맞게 잰다 (기획서 4.1-3)
        return HomeDestinationChange(destination, refreshNeeded = destination.enabled)
    }

    /** [present] 는 본문에 있는 키다 — 그 키만 바꾸고 나머지는 현재 값으로 둔다 (값 규칙은 [pick]) */
    @Transactional
    fun patchDestination(
        noteId: Long,
        destinationId: Long,
        request: HomeDestinationRequest,
        present: Set<String>,
    ): HomeDestinationChange {
        val destination =
            destinationRepository.findByIdAndNoteId(destinationId, noteId) ?: notFound(DESTINATION_NOT_FOUND)
        val values = destinationValues(request, destination, present)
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
        // 좌표·수단이 바뀌면 다시 잰다. 도착 시각은 자차 예측의 출발 시각을 바꾸므로 자차일 때만 다시 잰다
        // (대중교통의 지금 측정값은 도착 시각과 무관하다)
        return HomeDestinationChange(
            destination,
            refreshNeeded = changes.legsStale && (changes.location || changes.mode || destination.mode == MODE_CAR),
        )
    }

    @Transactional
    fun deleteDestination(noteId: Long, destinationId: Long) {
        destinationRepository.delete(
            destinationRepository.findByIdAndNoteId(destinationId, noteId) ?: notFound(DESTINATION_NOT_FOUND),
        )
        destinationRepository.flush()
    }

    /** 등록은 생략한 값을 기본값으로, 변경은 보낸 키만([pick]) 현재 값과 합친 뒤 통째로 검증한다 */
    private fun destinationValues(
        request: HomeDestinationRequest,
        current: HomeDestinationEntity?,
        present: Set<String>,
    ): DestinationValues {
        // 등록에서 생략하면 TRANSIT, 변경에서 null 을 보내면 거절한다(수단은 좌표만큼 값의 의미가 크다)
        val mode =
            pick(PatchKey.MODE, request.mode, current?.mode, present, fallback = MODE_TRANSIT)
                ?: badRequest(MODE_MESSAGE)
        if (mode != MODE_TRANSIT && mode != MODE_CAR) {
            badRequest(MODE_MESSAGE)
        }
        return DestinationValues(
            name = requireText(
                pick(PatchKey.NAME, request.name, current?.name, present),
                NAME_MESSAGE,
                MAX_NAME_LENGTH,
            ),
            placeName = requireMaxLength(
                pick(PatchKey.PLACE_NAME, request.placeName, current?.placeName, present) ?: "",
                MAX_PLACE_LENGTH,
                PLACE_NAME_MESSAGE,
            ),
            address = requireMaxLength(
                pick(PatchKey.ADDRESS, request.address, current?.address, present) ?: "",
                MAX_PLACE_LENGTH,
                ADDRESS_MESSAGE,
            ),
            lat = requireCoordinate(pick(PatchKey.LAT, request.lat, current?.lat, present), LAT_RANGE, LAT_MESSAGE),
            lng = requireCoordinate(pick(PatchKey.LNG, request.lng, current?.lng, present), LNG_RANGE, LNG_MESSAGE),
            visitsPerWeek = requireInRange(
                pick(PatchKey.VISITS_PER_WEEK, request.visitsPerWeek, current?.visitsPerWeek, present)
                    ?: DEFAULT_VISITS_PER_WEEK,
                VISITS_RANGE,
                VISITS_MESSAGE,
            ),
            arriveTime = pick(PatchKey.ARRIVE_TIME, request.arriveTime, current?.arriveTime, present)
                ?: badRequest(ARRIVE_TIME_MESSAGE),
            maxMinutes = pick(
                PatchKey.MAX_MINUTES,
                request.maxMinutes,
                current?.maxMinutes,
                present,
            )?.also(::requireNonNegative),
            mode = mode,
            parkingWon = pick(
                PatchKey.PARKING_WON,
                request.parkingWon,
                current?.parkingWon,
                present,
            )?.also(::requireNonNegative),
            enabled = pick(PatchKey.ENABLED, request.enabled, current?.enabled, present) ?: true,
            sortOrder = pick(PatchKey.SORT_ORDER, request.sortOrder, current?.sortOrder, present) ?: 0,
        )
    }

    // ── 후보지 ────────────────────────────────────────────────────────────

    @Transactional
    fun addCandidate(noteId: Long, request: HomeCandidateRequest): HomeCandidateChange {
        getNote(noteId)
        val values = candidateValues(request, current = null, present = emptySet())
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
        // 새 후보지의 구간은 아직 측정이 없다 — 노트의 켜진 목적지마다 수단에 맞게 잰다 (기획서 4.1-3)
        return HomeCandidateChange(candidate, refreshNeeded = true)
    }

    /** [present] 는 본문에 있는 키다 — 그 키만 바꾸고 나머지는 현재 값으로 둔다 (값 규칙은 [pick]) */
    @Transactional
    fun patchCandidate(
        noteId: Long,
        candidateId: Long,
        request: HomeCandidateRequest,
        present: Set<String>,
    ): HomeCandidateChange {
        val candidate = candidateRepository.findByIdAndNoteId(candidateId, noteId) ?: notFound(CANDIDATE_NOT_FOUND)
        val values = candidateValues(request, candidate, present)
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
        return HomeCandidateChange(candidate, refreshNeeded = locationChanged)
    }

    @Transactional
    fun deleteCandidate(noteId: Long, candidateId: Long) {
        candidateRepository.delete(
            candidateRepository.findByIdAndNoteId(candidateId, noteId) ?: notFound(CANDIDATE_NOT_FOUND),
        )
        candidateRepository.flush()
    }

    /** 등록은 생략한 값을 기본값으로, 변경은 보낸 키만([pick]) 현재 값과 합친 뒤 통째로 검증한다 */
    private fun candidateValues(
        request: HomeCandidateRequest,
        current: HomeCandidateEntity?,
        present: Set<String>,
    ): CandidateValues = CandidateValues(
        name = requireText(
            pick(PatchKey.NAME, request.name, current?.name, present),
            NAME_MESSAGE,
            MAX_NAME_LENGTH,
        ),
        kind = pick(PatchKey.KIND, request.kind?.name, current?.kind, present) ?: badRequest(KIND_MESSAGE),
        placeName = requireMaxLength(
            pick(PatchKey.PLACE_NAME, request.placeName, current?.placeName, present) ?: "",
            MAX_PLACE_LENGTH,
            PLACE_NAME_MESSAGE,
        ),
        address = requireMaxLength(
            pick(PatchKey.ADDRESS, request.address, current?.address, present) ?: "",
            MAX_PLACE_LENGTH,
            ADDRESS_MESSAGE,
        ),
        lat = requireCoordinate(pick(PatchKey.LAT, request.lat, current?.lat, present), LAT_RANGE, LAT_MESSAGE),
        lng = requireCoordinate(pick(PatchKey.LNG, request.lng, current?.lng, present), LNG_RANGE, LNG_MESSAGE),
        depositWan = (
            pick(PatchKey.DEPOSIT_WAN, request.depositWan, current?.depositWan, present)
                ?: badRequest(DEPOSIT_MESSAGE)
            ).also(::requireNonNegative),
        rentWan = (
            pick(PatchKey.RENT_WAN, request.rentWan, current?.rentWan, present)
                ?: badRequest(RENT_MESSAGE)
            ).also(::requireNonNegative),
        feeWan = (pick(PatchKey.FEE_WAN, request.feeWan, current?.feeWan, present) ?: 0).also(::requireNonNegative),
        homeScore = pick(PatchKey.HOME_SCORE, request.homeScore, current?.homeScore, present)
            ?.also { if (it !in HOME_SCORE_RANGE) badRequest(HOME_SCORE_MESSAGE) },
        memo = requireMaxLength(
            pick(PatchKey.MEMO, request.memo, current?.memo, present) ?: "",
            MAX_MEMO_LENGTH,
            MEMO_MESSAGE,
        ),
        sortOrder = pick(PatchKey.SORT_ORDER, request.sortOrder, current?.sortOrder, present) ?: 0,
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

    /**
     * 본문에서 쓸 값 — 변경은 본문에 키가 있으면 보낸 값(null 도 "지운다"는 뜻이다), 없으면 현재 값.
     * 등록([current] 가 null)은 키 목록과 무관하게 보낸 값, 없으면 [fallback] (요청 DTO 의 기본값 중 하나로만 쓰인다)
     */
    private fun <T> pick(key: String, request: T?, current: T?, present: Set<String>, fallback: T? = null): T? = when {
        current == null -> request ?: fallback
        key in present -> request
        else -> current
    }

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

    private fun requirePositive(value: Double): Double {
        if (value <= 0.0 || value.isNaN()) {
            badRequest("연비는 0보다 커야 합니다")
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

        private const val WEIGHT_RANGE_MESSAGE = "가중치는 0~1 사이의 값이어야 합니다"
        private const val MODE_MESSAGE = "이동 수단은 TRANSIT 또는 CAR 이어야 합니다"
        private const val NAME_MESSAGE = "이름은 1~100자로 입력해주세요"
        private const val PLACE_NAME_MESSAGE = "장소명은 200자 이내로 입력해주세요"
        private const val ADDRESS_MESSAGE = "주소는 200자 이내로 입력해주세요"
        private const val LAT_MESSAGE = "위도는 33~39 사이여야 합니다"
        private const val LNG_MESSAGE = "경도는 124~133 사이여야 합니다"
        private const val VISITS_MESSAGE = "주당 방문 횟수는 1~7 사이여야 합니다"
        private const val ARRIVE_TIME_MESSAGE = "도착 시각을 입력해주세요"
        private const val KIND_MESSAGE = "종류를 선택해주세요"
        private const val DEPOSIT_MESSAGE = "보증금을 입력해주세요"
        private const val RENT_MESSAGE = "월세를 입력해주세요"
        private const val HOME_SCORE_MESSAGE = "주거 점수는 0~5 사이여야 합니다"
        private const val MEMO_MESSAGE = "메모는 2000자 이내로 입력해주세요"
        private const val NOTE_NOT_FOUND = "노트를 찾을 수 없습니다"
        private const val DESTINATION_NOT_FOUND = "목적지를 찾을 수 없습니다"
        private const val CANDIDATE_NOT_FOUND = "후보지를 찾을 수 없습니다"
    }
}

/** PATCH 본문의 키(snake_case) — 컨트롤러가 본문에 있는 키만 [HomeNoteService] 에 넘긴다 */
private object PatchKey {
    const val TITLE = "title"
    const val WEIGHT_TIME = "weight_time"
    const val WEIGHT_COST = "weight_cost"
    const val WEIGHT_HOME = "weight_home"
    const val BUDGET_MONTHLY_WAN = "budget_monthly_wan"
    const val SETTINGS = "settings"
    const val SETTINGS_KEY_PREFIX = "settings."

    const val NAME = "name"
    const val PLACE_NAME = "place_name"
    const val ADDRESS = "address"
    const val LAT = "lat"
    const val LNG = "lng"
    const val VISITS_PER_WEEK = "visits_per_week"
    const val ARRIVE_TIME = "arrive_time"
    const val MAX_MINUTES = "max_minutes"
    const val MODE = "mode"
    const val PARKING_WON = "parking_won"
    const val ENABLED = "enabled"
    const val SORT_ORDER = "sort_order"

    const val KIND = "kind"
    const val DEPOSIT_WAN = "deposit_wan"
    const val RENT_WAN = "rent_wan"
    const val FEE_WAN = "fee_wan"
    const val HOME_SCORE = "home_score"
    const val MEMO = "memo"
}
