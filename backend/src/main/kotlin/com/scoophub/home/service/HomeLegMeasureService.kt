package com.scoophub.home.service

import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoNaviClient
import com.scoophub.external.kakao.KakaoRouteNotFoundException
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.external.kakao.dto.KakaoCarPrediction
import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.repository.HomeApiUsageCommandRepository
import com.scoophub.home.repository.HomeCandidateRepository
import com.scoophub.home.repository.HomeDestinationRepository
import com.scoophub.home.repository.HomeLegSampleCommandRepository
import com.scoophub.home.repository.HomeLegStatQueryRepository
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_CAR
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_TRANSIT
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.SLOT_NOW
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.SLOT_PRED
import com.scoophub.home.repository.HomeNoteRepository
import com.scoophub.home.vo.HomeKst
import com.scoophub.home.vo.HomeLeg
import com.scoophub.home.vo.HomeMeasureNowReport
import com.scoophub.home.vo.HomeMeasureResult
import com.scoophub.home.vo.HomeSampleUpsert
import com.scoophub.home.vo.HomeSettings
import com.scoophub.home.vo.HomeSlotRunReport
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.data.repository.findByIdOrNull
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Clock
import java.time.DayOfWeek
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

private val log = KotlinLogging.logger {}

/**
 * 구간 측정 — 카카오를 부르고 home_leg_sample 을 쓰는 유일한 곳.
 *
 * - 대중교통: 출근 슬롯(잡) 또는 지금(NOW)에 한 번 불러 구간·슬롯·날짜마다 한 표본. 같은 날 다시 재면 덮어쓴다
 * - 자차: 내일부터 7일 안의 평일([MAX_PREDICT_DAYS_AHEAD], 공휴일 제외) 최대 [WEEKDAYS_TO_PREDICT]일마다 두 번
 *   (도착 60분 전 → 도착 − 첫 소요 시간) 불러 두 번째 값의 중앙값을 PRED 한 행으로
 * - 노트 변경 뒤의 갱신([refreshLegsOfDestination]·[refreshLegsOfCandidate])은 영향 받는 구간만 수단에 맞게 잰다
 * - 외부 호출 전마다 [dailyCallCap] 일일 상한을 home_api_usage 에 원자적으로 예약하고, 넘으면 부르지 않는다
 *
 * 트랜잭션은 걸지 않는다 — 저장은 한 문장(UPSERT)씩이고, 트랜잭션 안에서 외부 API 를 부르지 않는다 (spring.md 5절).
 * 카카오 실패만 실패 결과로 돌려주고 저장 실패 등 그 밖의 예외는 그대로 번진다 — 호출자가 스택과 함께 기록한다.
 * 로그에는 구간 id 와 실패 종류만 남긴다 — 이름·좌표·주소·응답 본문은 쓰지 않는다
 */
@Service
class HomeLegMeasureService(
    private val noteRepository: HomeNoteRepository,
    private val destinationRepository: HomeDestinationRepository,
    private val candidateRepository: HomeCandidateRepository,
    private val sampleCommandRepository: HomeLegSampleCommandRepository,
    private val usageCommandRepository: HomeApiUsageCommandRepository,
    private val transitClient: KakaoTransitClient,
    private val naviClient: KakaoNaviClient,
    private val holidays: HomeHolidayCalendar,
    private val clock: Clock,
) {
    /** "지금 측정" — 노트의 모든 구간(후보지 × 켜진 목적지). 대중교통은 NOW 로 한 번, 자차는 예측을 다시 */
    fun measureNow(noteId: Long): HomeMeasureNowReport {
        val note = noteRepository.findByIdOrNull(noteId) ?: notFound()
        val destinations = destinationRepository.findByNoteIdOrderById(noteId).filter { it.enabled }
        val results = candidateRepository.findByNoteIdOrderById(noteId).flatMap { candidate ->
            destinations.map { destination -> measureLeg(HomeLeg(note, candidate, destination)) }
        }
        return reportOf(results)
    }

    /**
     * 출근 슬롯 하나를 잰다 — 최근 [ACTIVE_WINDOW] 안에 연 노트의 켜진 대중교통 목적지 구간만, 하나씩 차례로.
     * 슬롯 시각이 도착 시각과 같거나 늦은 구간은 부르지 않는다. 일일 상한에 닿으면 멈춘다 (늦게 재면 다른 슬롯의 값이 된다)
     */
    fun measureCommuteSlot(slot: String): HomeSlotRunReport {
        val since = clock.instant().minus(ACTIVE_WINDOW)
        val notes = noteRepository.findByLastOpenedAtGreaterThanEqual(since).sortedBy { it.id }
        val noteIds = notes.mapNotNull { it.id }
        val candidatesByNote = candidateRepository.findByNoteIdInOrderById(noteIds).groupBy { it.noteId }
        val transitDestinations = enabledDestinations(noteIds, MODE_TRANSIT)
        val destinationsByNote = transitDestinations.groupBy { it.noteId }
        val slotTime = slotTime(slot)
        val legs = notes.flatMap { note ->
            candidatesByNote[note.id].orEmpty().flatMap { candidate ->
                destinationsByNote[note.id].orEmpty()
                    .filter { slotTime < it.arriveTime }
                    .map { HomeLeg(note, candidate, it) }
            }
        }

        var succeeded = 0
        val failures = mutableListOf<HomeMeasureResult.Failure>()
        var capReached = false
        for (leg in legs) {
            when (val result = measureTransit(leg, slot)) {
                is HomeMeasureResult.Success -> succeeded++

                is HomeMeasureResult.Failure -> {
                    failures += result
                    if (result.reason == REASON_CAP) {
                        capReached = true
                        break
                    }
                }
            }
        }
        return HomeSlotRunReport(
            slot = slot,
            legCount = legs.size,
            succeeded = succeeded,
            failed = failures,
            capReached = capReached,
        )
    }

    /**
     * 목적지 하나의 구간(모든 후보지 × 이 목적지)을 다시 잰다 — 목적지를 만들거나 위치·수단·(자차의) 도착 시각을 바꿨을 때.
     * 대중교통은 지금 시각으로 1회(NOW), 자차는 예측. 꺼진 목적지는 재지 않는다. 노트 변경 뒤 실행기에서 부른다 (HomeNoteFacade)
     */
    fun refreshLegsOfDestination(noteId: Long, destinationId: Long): List<HomeMeasureResult> {
        val destination = destinationRepository.findByIdAndNoteId(destinationId, noteId) ?: return emptyList()
        if (!destination.enabled) {
            return emptyList()
        }
        val note = noteRepository.findByIdOrNull(noteId) ?: return emptyList()
        return candidateRepository.findByNoteIdOrderById(noteId).map { measureLeg(HomeLeg(note, it, destination)) }
    }

    /** 후보지 하나의 구간(이 후보지 × 노트의 켜진 목적지)을 다시 잰다 — 후보지를 만들거나 위치를 바꿨을 때 */
    fun refreshLegsOfCandidate(noteId: Long, candidateId: Long): List<HomeMeasureResult> {
        val note = noteRepository.findByIdOrNull(noteId) ?: return emptyList()
        val candidate = candidateRepository.findByIdAndNoteId(candidateId, noteId) ?: return emptyList()
        return destinationRepository.findByNoteIdOrderById(noteId)
            .filter { it.enabled }
            .map { measureLeg(HomeLeg(note, candidate, it)) }
    }

    /** 구간 하나를 수단에 맞게 잰다 — 대중교통은 지금 측정(NOW), 자차는 예측 */
    private fun measureLeg(leg: HomeLeg): HomeMeasureResult =
        if (leg.destination.mode == MODE_CAR) predictCar(leg) else measureTransit(leg, SLOT_NOW)

    private fun reportOf(results: List<HomeMeasureResult>): HomeMeasureNowReport = HomeMeasureNowReport(
        requested = results.size,
        succeeded = results.count { it is HomeMeasureResult.Success },
        failed = results.filterIsInstance<HomeMeasureResult.Failure>(),
    )

    /** 켜진 목적지 — 수단별로, 노트·id 순 */
    private fun enabledDestinations(noteIds: Collection<Long>, mode: String): List<HomeDestinationEntity> =
        destinationRepository.findByNoteIdInAndEnabledTrueAndModeOrderById(noteIds, mode)

    // ── 대중교통 ──────────────────────────────────────────────────────────

    /**
     * 카카오 실패(호출 실패·경로 없음)만 실패 결과로 바꾼다. 저장 실패 등 그 밖의 예외는 여기서 삼키지 않고 번진다 —
     * 조용히 "측정 실패" 로 남기면 원인을 알 수 없어서다. 호출자가 스택과 함께 기록한다 (HomeNoteFacade·HomeMeasureJob)
     */
    private fun measureTransit(leg: HomeLeg, slot: String): HomeMeasureResult {
        if (!reserve(MODE_TRANSIT)) {
            return failed(leg, REASON_CAP)
        }
        val route = try {
            transitClient.route(
                startLng = leg.candidate.lng,
                startLat = leg.candidate.lat,
                endLng = leg.destination.lng,
                endLat = leg.destination.lat,
                startName = displayName(leg.candidate.placeName, leg.candidate.name),
                endName = displayName(leg.destination.placeName, leg.destination.name),
            )
        } catch (e: KakaoApiException) {
            return failed(leg, reasonOf(e))
        } catch (e: KakaoRouteNotFoundException) {
            return failed(leg, REASON_NO_ROUTE)
        }
        val sample = HomeSampleUpsert(
            candidateId = idOf(leg.candidate),
            destinationId = idOf(leg.destination),
            mode = MODE_TRANSIT,
            slot = slot,
            measuredDate = today(),
            minutes = route.minutes,
            fareWon = route.fareWon,
            distanceM = route.distanceM,
            transfers = route.transfers,
            summary = route.summary,
            landingUrl = route.landingUrl,
            measuredAt = clock.instant(),
        )
        sampleCommandRepository.upsert(sample)
        return HomeMeasureResult.Success(sample)
    }

    // ── 자차 ──────────────────────────────────────────────────────────────

    private sealed interface NaviCall {
        data class Ok(val prediction: KakaoCarPrediction) : NaviCall

        data class Failed(val reason: String) : NaviCall
    }

    /**
     * 오늘 이후 공휴일이 아닌 평일 [WEEKDAYS_TO_PREDICT]일마다 두 번 부르고 두 번째 값만 모은다.
     * 하루라도 성공하면 중앙값 한 행을 남긴다 — 모두 실패하면 마지막 실패 이유를 돌려준다
     */
    private fun predictCar(leg: HomeLeg): HomeMeasureResult {
        val targets = nextWeekdays(today())
        val candidateId = idOf(leg.candidate)
        val destinationId = idOf(leg.destination)
        if (targets.size < WEEKDAYS_TO_PREDICT) {
            // 연휴·주말이 이어져 7일 안에 평일이 5일 미만이다 — 더 멀리는 카카오가 받지 않는다
            log.warn {
                "home car prediction has few weekdays. candidateId=$candidateId, destinationId=$destinationId, weekdays=${targets.size}"
            }
        }
        if (targets.isEmpty()) {
            return HomeMeasureResult.Failure(candidateId, destinationId, REASON_NO_WEEKDAY)
        }

        val kept = mutableListOf<Pair<LocalDate, KakaoCarPrediction>>()
        var lastReason = REASON_CALL_FAILED
        for (target in targets) {
            predictDay(leg, target) { lastReason = it }?.let { kept += target to it }
        }
        val failedDays = targets.size - kept.size
        if (failedDays > 0) {
            val candidateId = idOf(leg.candidate)
            val destinationId = idOf(leg.destination)
            if (kept.isEmpty()) {
                log.warn {
                    "home car prediction failed. candidateId=$candidateId, destinationId=$destinationId, reason=$lastReason"
                }
            } else {
                log.debug {
                    "home car prediction skipped some days. candidateId=$candidateId, destinationId=$destinationId, failedDays=$failedDays"
                }
            }
        }
        if (kept.isEmpty()) {
            return HomeMeasureResult.Failure(idOf(leg.candidate), idOf(leg.destination), lastReason)
        }

        val predictions = kept.map { it.second }
        val settings = HomeSettings.from(leg.note.settings)
        val distanceM = median(predictions.map { it.distanceM })
        val tollWon = median(predictions.map { it.tollWon }).roundToInt()
        val fareWon = fuelWon(distanceM, settings).add(BigDecimal(tollWon)).toInt()
        // 요약은 분 순으로 세운 가운데 구간(짝수면 아래쪽)의 것 — 홀수면 정확한 중앙값 구간이다
        val medianLeg = predictions.sortedBy { it.minutes }[(predictions.size - 1) / TWO]
        val sample = HomeSampleUpsert(
            candidateId = idOf(leg.candidate),
            destinationId = idOf(leg.destination),
            mode = MODE_CAR,
            slot = SLOT_PRED,
            measuredDate = targets.first(),
            minutes = median(predictions.map { it.minutes }).roundToInt(),
            fareWon = fareWon,
            distanceM = distanceM.roundToInt(),
            transfers = null,
            summary = "${medianLeg.summary} · ${kept.size}일 예측 중앙값",
            landingUrl = "",
            measuredAt = clock.instant(),
        )
        // 구간의 PRED 행은 하나 — 첫 목표 평일이 달라지면 UPSERT 가 안 묻고 새 행이 생기므로 먼저 지운다
        sampleCommandRepository.deletePredictions(sample.candidateId, sample.destinationId)
        sampleCommandRepository.upsert(sample)
        return HomeMeasureResult.Success(sample)
    }

    /** 하루치 예측 — 두 번째 호출의 값. 실패하면 [onFailure] 로 이유를 넘기고 null (첫 호출이 실패하면 두 번째는 부르지 않는다) */
    private fun predictDay(leg: HomeLeg, target: LocalDate, onFailure: (String) -> Unit): KakaoCarPrediction? {
        val arrive = leg.destination.arriveTime
        val first = when (val call = callNavi(leg, target.atTime(arrive).minusHours(1))) {
            is NaviCall.Failed -> {
                onFailure(call.reason)
                return null
            }

            is NaviCall.Ok -> call.prediction
        }
        return when (val call = callNavi(leg, target.atTime(arrive).minusMinutes(first.minutes.toLong()))) {
            is NaviCall.Failed -> {
                onFailure(call.reason)
                null
            }

            is NaviCall.Ok -> call.prediction
        }
    }

    private fun callNavi(leg: HomeLeg, departure: LocalDateTime): NaviCall {
        if (!reserve(MODE_CAR)) {
            return NaviCall.Failed(REASON_CAP)
        }
        return try {
            NaviCall.Ok(
                naviClient.predict(
                    startLng = leg.candidate.lng,
                    startLat = leg.candidate.lat,
                    endLng = leg.destination.lng,
                    endLat = leg.destination.lat,
                    departureTime = departure,
                ),
            )
        } catch (e: KakaoApiException) {
            // 대중교통과 같이 카카오 실패만 실패 결과로 바꾸고 나머지 예외는 번진다
            NaviCall.Failed(reasonOf(e))
        } catch (e: KakaoRouteNotFoundException) {
            NaviCall.Failed(REASON_NO_ROUTE)
        }
    }

    private fun nextWeekdays(today: LocalDate): List<LocalDate> = nextWeekdays(today, holidays::isHoliday)

    /** 중앙값 — 짝수 개수면 가운데 둘의 평균(소수 가능). 반올림은 [roundToInt] 에서 HALF_UP 으로 한다 */
    private fun median(values: List<Int>): BigDecimal {
        val sorted = values.sorted()
        return if (sorted.size % 2 == 1) {
            BigDecimal(sorted[sorted.size / TWO])
        } else {
            BigDecimal(sorted[sorted.size / TWO - 1] + sorted[sorted.size / TWO]).divide(TWO_DECIMAL)
        }
    }

    private fun BigDecimal.roundToInt(): Int = setScale(0, RoundingMode.HALF_UP).toInt()

    /** 유류비 = 거리(km) ÷ 연비(km/L) × 유류비(원/L). 연비는 Double 이라 문자열로 BigDecimal 을 만든다 */
    private fun fuelWon(distanceM: BigDecimal, settings: HomeSettings): BigDecimal = distanceM
        .divide(METRES_PER_KILOMETRE, KILOMETRE_SCALE, RoundingMode.HALF_UP)
        .divide(BigDecimal(settings.fuelEfficiency.toString()), FUEL_SCALE, RoundingMode.HALF_UP)
        .multiply(BigDecimal(settings.fuelPrice))
        .setScale(0, RoundingMode.HALF_UP)

    // ── 공통 ──────────────────────────────────────────────────────────────

    /** 외부 호출 전에 오늘(KST)의 호출 수를 예약(1 올린다)한다 — 이미 [dailyCallCap] 에 닿았으면 false, 그때는 세지 않는다 */
    private fun reserve(kind: String): Boolean = usageCommandRepository.reserve(today(), kind, dailyCallCap(kind)) != null

    private fun today(): LocalDate = HomeKst.today(clock)

    /** 카카오에 넘기는 이름 — 장소 검색에서 고른 이름, 없으면 사용자가 지은 이름 */
    private fun displayName(placeName: String, name: String): String = placeName.ifBlank { name }

    private fun idOf(destination: HomeDestinationEntity): Long = requireNotNull(destination.id)

    private fun idOf(candidate: HomeCandidateEntity): Long = requireNotNull(candidate.id)

    private fun failed(leg: HomeLeg, reason: String): HomeMeasureResult.Failure {
        val failure = HomeMeasureResult.Failure(idOf(leg.candidate), idOf(leg.destination), reason)
        log.warn {
            "home leg measure failed. candidateId=${failure.candidateId}, destinationId=${failure.destinationId}, reason=$reason"
        }
        return failure
    }

    private fun notFound(): Nothing = throw ResponseStatusException(HttpStatus.NOT_FOUND, NOTE_NOT_FOUND)

    /** 실패 이유는 HTTP 상태 코드로만 만든다 — 카카오 예외 메시지에는 좌표·이름이 담긴 요청 주소가 있을 수 있다 */
    private fun reasonOf(e: KakaoApiException): String = e.statusCode?.let { "HTTP $it" } ?: REASON_CALL_FAILED

    companion object {
        /**
         * 하루 호출 상한 — 카카오 무료 쿼터와 같은 값이다(대중교통 경로 1,000건/일, 자동차 길찾기 5,000건/일, 도보 길찾기 1,000건/일).
         * 자체 상한은 두지 않는다: 사용자가 한 명이라 자동 측정이 쿼터를 다 쓸 규모가 아니라고 소유자가 정했다(2026-12-14).
         * 상한은 호출이 쿼터를 넘어 계속 거절당하지 않게 세는 용도다 — 닿으면 그날 남은 측정을 멈추고 알린다
         */
        const val DAILY_CALL_CAP_TRANSIT = 1_000
        const val DAILY_CALL_CAP_CAR = 5_000
        const val DAILY_CALL_CAP_WALK = 1_000

        fun dailyCallCap(kind: String): Int = when (kind) {
            MODE_CAR -> DAILY_CALL_CAP_CAR
            HomeTimetableService.API_KIND_WALK -> DAILY_CALL_CAP_WALK
            else -> DAILY_CALL_CAP_TRANSIT
        }

        /** 자차 예측에 쓰는 평일 수 — 요일마다 같은 도착 시각이라도 값이 최대 10분까지 달라져 여러 날의 중앙값을 쓴다 */
        const val WEEKDAYS_TO_PREDICT = 5

        /** 자차 예측으로 볼 수 있는 최대 며칠 뒤(포함) — 카카오내비 미래 운행 API 가 7일 뒤의 출발 시각까지만 받는다 */
        const val MAX_PREDICT_DAYS_AHEAD = 7

        /** 이 안에 연 노트만 슬롯 측정한다 */
        val ACTIVE_WINDOW: Duration = Duration.ofDays(14)

        const val REASON_CAP = "일일 상한 도달"
        const val REASON_NO_ROUTE = "경로 없음"
        const val REASON_CALL_FAILED = "호출 실패"
        const val REASON_NO_WEEKDAY = "예측 가능한 평일 없음"

        private const val NOTE_NOT_FOUND = "노트를 찾을 수 없습니다"

        private const val TWO = 2
        private val TWO_DECIMAL = BigDecimal(TWO)
        private val METRES_PER_KILOMETRE = BigDecimal(1_000)
        private const val KILOMETRE_SCALE = 3
        private const val FUEL_SCALE = 6

        /**
         * 자차 예측 대상 평일 — 내일부터 [MAX_PREDICT_DAYS_AHEAD]일째까지 보이는 평일(공휴일 제외) 중 이른 [WEEKDAYS_TO_PREDICT]일.
         * 카카오내비 미래 운행 API 가 출발 시각을 7일 뒤까지만 받아서 그보다 먼 날은 보지 않는다
         */
        internal fun nextWeekdays(today: LocalDate, isHoliday: (LocalDate) -> Boolean): List<LocalDate> =
            generateSequence(today.plusDays(1)) { it.plusDays(1) }
                .take(MAX_PREDICT_DAYS_AHEAD)
                .filterNot { it.dayOfWeek == DayOfWeek.SATURDAY || it.dayOfWeek == DayOfWeek.SUNDAY || isHoliday(it) }
                .take(WEEKDAYS_TO_PREDICT)
                .toList()

        /** 출근 슬롯 코드(0730) → 시각 */
        fun slotTime(slot: String): LocalTime = LocalTime.of(slot.substring(0, 2).toInt(), slot.substring(2, 4).toInt())
    }
}
