package com.scoophub.home

import com.scoophub.TestcontainersConfiguration
import com.scoophub.home.enums.HomeConfidenceEnum
import com.scoophub.home.repository.HomeLegStatQueryRepository
import com.scoophub.home.vo.HomeLegStatRow
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.tuple
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate
import java.time.LocalTime

/** 대중교통 구간의 통상 시간 집계 — 기획서 5.7절 규칙. 기대값은 참조 구현(scoophub-home-compare-score-model.py)으로 확인했다 */
@SpringBootTest
@Import(TestcontainersConfiguration::class)
class HomeLegStatQueryRepositoryTest @Autowired constructor(
    private val jdbcClient: JdbcClient,
    private val transactionTemplate: TransactionTemplate,
    private val repository: HomeLegStatQueryRepository,
) {
    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)

    @BeforeEach
    fun clean() = fixtures.clean()

    /** 노트의 구간이 하나일 때 그 구간의 통계 행 */
    private fun stat(leg: HomeTestFixtures.Leg): HomeLegStatRow =
        repository.findTransitStats(leg.noteId, HomeTestFixtures.TODAY).single()

    @Test
    fun `노트의 후보지 × 켜진 목적지마다 행을 만든다`() {
        // given — 노트 A: 후보지 2개 · 목적지 2개(하나는 꺼짐). 노트 B: 후보지 1개 · 목적지 1개
        val today = HomeTestFixtures.TODAY
        val noteA = fixtures.insertNote(title = "A")
        val candidateA1 = fixtures.insertCandidate(noteA, name = "A1")
        val candidateA2 = fixtures.insertCandidate(noteA, name = "A2")
        val destinationA1 = fixtures.insertDestination(noteA, name = "회사")
        fixtures.insertDestination(noteA, name = "꺼진 목적지", enabled = false)
        val noteB = fixtures.insertNote(title = "B")
        val candidateB = fixtures.insertCandidate(noteB)
        val destinationB = fixtures.insertDestination(noteB)
        fixtures.insertSample(candidateB, destinationB, slot = "0730", date = today, minutes = 22)

        // when
        val rows = repository.findTransitStats(noteA, today)

        // then — 노트의 후보지 × 켜진 목적지 조합만, 다른 노트의 구간과 꺼진 목적지는 섞이지 않는다
        assertThat(rows)
            .extracting(HomeLegStatRow::candidateId, HomeLegStatRow::destinationId)
            .containsExactly(
                tuple(candidateA1, destinationA1),
                tuple(candidateA2, destinationA1),
            )
    }

    @Test
    fun `표본이 1개면 그 값이 통상 시간이고 측정 중이다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(22))

        // when
        val row = stat(leg)

        // then
        assertThat(row.minutes).isEqualTo(22.0)
        assertThat(row.sampleCount).isEqualTo(1)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.MEASURING)
        assertThat(row.minMinutes).isEqualTo(22)
        assertThat(row.maxMinutes).isEqualTo(22)
        assertThat(row.arrivalOver).isFalse()
    }

    @Test
    fun `표본이 3개까지는 측정 중이다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(21, 22, 23))

        // when
        val row = stat(leg)

        // then
        assertThat(row.sampleCount).isEqualTo(3)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.MEASURING)
    }

    @Test
    fun `표본이 4개면 보통이다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(21, 22, 23, 24))

        // when
        val row = stat(leg)

        // then
        assertThat(row.sampleCount).isEqualTo(4)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.NORMAL)
    }

    @Test
    fun `표본이 9개까지는 보통이다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = List(9) { 22 })

        // when
        val row = stat(leg)

        // then
        assertThat(row.sampleCount).isEqualTo(9)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.NORMAL)
    }

    @Test
    fun `표본이 10개면 안정이다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = List(10) { 22 })

        // when
        val row = stat(leg)

        // then
        assertThat(row.sampleCount).isEqualTo(10)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.STABLE)
    }

    @Test
    fun `표본이 모두 같으면 오차는 최소 ±2분이다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(22, 22, 22, 22))

        // when
        val row = stat(leg)

        // then — (75백분위 − 25백분위) ÷ 2 = 0 이지만 최소 ±2분
        assertThat(row.minutes).isEqualTo(22.0)
        assertThat(row.errorMinutes).isEqualTo(2)
    }

    @Test
    fun `오차는 보간한 75·25백분위 차이의 절반이다 — 30 34 38 42 46 50 은 40±5`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            minutes = listOf(30, 34, 38, 42, 46, 50),
        )

        // when
        val row = stat(leg)

        // then — 참조 구현: median 40, p25 35, p75 45 → (45 − 35) ÷ 2 = 5
        assertThat(row.minutes).isEqualTo(40.0)
        assertThat(row.errorMinutes).isEqualTo(5)
        assertThat(row.minMinutes).isEqualTo(30)
        assertThat(row.maxMinutes).isEqualTo(50)
        assertThat(row.sampleCount).isEqualTo(6)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.NORMAL)
    }

    @Test
    fun `최근 30일 창 — 31일 전 표본은 빼고 30일 전 표본은 넣는다`() {
        // given
        val leg = fixtures.insertLeg()
        val today = HomeTestFixtures.TODAY
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            date = today.minusDays(31),
            minutes = 999,
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            date = today.minusDays(30),
            minutes = 22,
        )
        fixtures.insertSample(leg.candidateId, leg.destinationId, slot = "0730", date = today, minutes = 22)

        // when
        val row = stat(leg)

        // then — measured_date 가 today−30 ~ today (양끝 포함)인 표본만 쓴다
        assertThat(row.sampleCount).isEqualTo(2)
        assertThat(row.minutes).isEqualTo(22.0)
        assertThat(row.maxMinutes).isEqualTo(22)
    }

    @Test
    fun `지금 측정·자차 예측 표본은 통상 시간 계산에 넣지 않는다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(22, 22))
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "NOW",
            date = HomeTestFixtures.TODAY,
            minutes = 99,
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            mode = "CAR",
            slot = "PRED",
            date = HomeTestFixtures.TODAY,
            minutes = 77,
        )

        // when
        val row = stat(leg)

        // then — 출근 슬롯 4개의 대중교통 표본만 센다
        assertThat(row.sampleCount).isEqualTo(2)
        assertThat(row.maxMinutes).isEqualTo(22)
    }

    @Test
    fun `가장 최근 지금 측정 표본을 임시값으로 돌려준다`() {
        // given — 출근 슬롯 표본이 없는 구간. 지금 측정 2개(오래된 것·최근 것)와 더 최근의 자차 예측 1개
        val leg = fixtures.insertLeg()
        val today = HomeTestFixtures.TODAY
        val kst = HomeTestFixtures.KST
        val older = today.minusDays(2).atTime(11, 0).atZone(kst).toInstant()
        val newest = today.minusDays(1).atTime(11, 12).atZone(kst).toInstant()
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "NOW",
            date = today.minusDays(2),
            minutes = 21,
            fareWon = 1400,
            summary = "지금-옛",
            landingUrl = "https://map.kakao.com/old",
            measuredAt = older,
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "NOW",
            date = today.minusDays(1),
            minutes = 25,
            fareWon = 1500,
            summary = "지금-최근",
            landingUrl = "https://map.kakao.com/new",
            measuredAt = newest,
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            mode = "CAR",
            slot = "PRED",
            date = today,
            minutes = 20,
            measuredAt = newest.plusSeconds(3600),
        )

        // when
        val row = stat(leg)

        // then — 자차 예측(PRED)은 임시값으로 쓰지 않는다
        assertThat(row.minutes).isNull()
        assertThat(row.sampleCount).isZero()
        assertThat(row.tempMinutes).isEqualTo(25)
        assertThat(row.tempFareWon).isEqualTo(1500)
        assertThat(row.tempSummary).isEqualTo("지금-최근")
        assertThat(row.tempLandingUrl).isEqualTo("https://map.kakao.com/new")
        assertThat(row.tempMeasuredAt).isEqualTo(newest)
    }

    @Test
    fun `도착 08시 30분에 07시 30분·08시 00분 슬롯이 모두 맞으면 두 슬롯 표본을 함께 쓴다`() {
        // given — 07:30 + 22분 = 07:52, 08:00 + 23분 = 08:23 (둘 다 08:30 안)
        val leg = fixtures.insertLeg(arriveTime = LocalTime.of(8, 30))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(22, 22))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0800", minutes = listOf(23, 23))

        // when
        val row = stat(leg)

        // then — 참조 구현: [22, 22, 23, 23] → 22.5±2 (n=4, 보통)
        assertThat(row.sampleCount).isEqualTo(4)
        assertThat(row.minutes).isEqualTo(22.5)
        assertThat(row.errorMinutes).isEqualTo(2)
        assertThat(row.minMinutes).isEqualTo(22)
        assertThat(row.maxMinutes).isEqualTo(23)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.NORMAL)
        assertThat(row.arrivalOver).isFalse()
    }

    @Test
    fun `슬롯 시각에 중앙값을 더한 값이 도착 시각을 넘기는 슬롯은 통계에서 뺀다`() {
        // given — 도착 08:00. 07:30 + 25분 = 07:55 (포함), 08:00 + 41분 = 08:41 (제외)
        val leg = fixtures.insertLeg(arriveTime = LocalTime.of(8, 0))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(25, 25))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0800", minutes = listOf(40, 41, 42))

        // when
        val row = stat(leg)

        // then — 08:00 슬롯이 맞는 슬롯이 하나라도 있으므로 가장 이른 슬롯으로 대체하지 않는다
        assertThat(row.sampleCount).isEqualTo(2)
        assertThat(row.minutes).isEqualTo(25.0)
        assertThat(row.maxMinutes).isEqualTo(25)
        assertThat(row.arrivalOver).isFalse()
    }

    @Test
    fun `슬롯 시각에 중앙값을 더한 값이 도착 시각과 같으면 그 슬롯을 쓴다`() {
        // given — 도착 08:30. 07:30 + 22분 = 07:52, 08:00 + 30분 = 08:30 (같으므로 포함), 08:30 + 10분 = 08:40 (제외)
        val leg = fixtures.insertLeg(arriveTime = LocalTime.of(8, 30))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(22))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0800", minutes = listOf(30, 30))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0830", minutes = listOf(10, 10))

        // when
        val row = stat(leg)

        // then — 참조 구현: [22, 30, 30] → 30±2 (n=3, 측정 중)
        assertThat(row.sampleCount).isEqualTo(3)
        assertThat(row.minutes).isEqualTo(30.0)
        assertThat(row.errorMinutes).isEqualTo(2)
        assertThat(row.minMinutes).isEqualTo(22)
        assertThat(row.maxMinutes).isEqualTo(30)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.MEASURING)
        assertThat(row.arrivalOver).isFalse()
    }

    @Test
    fun `표본이 0개인 슬롯은 판정하지 않는다`() {
        // given — 도착 08:00. 07:30 + 25분 = 07:55 (포함), 08:00 슬롯은 표본 없음, 08:30 + 5분 = 08:35 (제외)
        val leg = fixtures.insertLeg(arriveTime = LocalTime.of(8, 0))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(25, 25))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0830", minutes = listOf(5, 5))

        // when
        val row = stat(leg)

        // then — 표본 없는 08:00 슬롯은 심판 대상이 아니라 도착 시각 초과로 이어지지 않는다
        assertThat(row.sampleCount).isEqualTo(2)
        assertThat(row.minutes).isEqualTo(25.0)
        assertThat(row.arrivalOver).isFalse()
    }

    @Test
    fun `맞는 슬롯이 없으면 가장 이른 슬롯을 쓰고 도착 시각 초과로 표시한다`() {
        // given — 도착 08:30. 07:30 + 63.5분 = 08:33:30, 08:00 + 66.5분 = 09:06:30 (둘 다 넘는다)
        val leg = fixtures.insertLeg(arriveTime = LocalTime.of(8, 30))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(63, 64))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0800", minutes = listOf(66, 67))

        // when
        val row = stat(leg)

        // then — 가장 이른 07:30 슬롯 표본만 쓴다. 참조 구현: [63, 64] → 63.5±2
        assertThat(row.sampleCount).isEqualTo(2)
        assertThat(row.minutes).isEqualTo(63.5)
        assertThat(row.errorMinutes).isEqualTo(2)
        assertThat(row.minMinutes).isEqualTo(63)
        assertThat(row.maxMinutes).isEqualTo(64)
        assertThat(row.confidence).isEqualTo(HomeConfidenceEnum.MEASURING)
        assertThat(row.arrivalOver).isTrue()
    }

    @Test
    fun `맞는 슬롯이 없을 때는 표본이 있는 가장 이른 슬롯을 쓴다`() {
        // given — 도착 08:00. 07:30 슬롯은 표본 없음, 08:00 + 66.5분 = 09:06:30, 08:30 + 70분 = 09:40
        val leg = fixtures.insertLeg(arriveTime = LocalTime.of(8, 0))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0800", minutes = listOf(66, 67))
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0830", minutes = listOf(70, 70))

        // when
        val row = stat(leg)

        // then — 표본 없는 07:30 이 아니라 08:00 슬롯을 쓴다. 참조 구현: [66, 67] → 66.5±2
        assertThat(row.sampleCount).isEqualTo(2)
        assertThat(row.minutes).isEqualTo(66.5)
        assertThat(row.minMinutes).isEqualTo(66)
        assertThat(row.maxMinutes).isEqualTo(67)
        assertThat(row.arrivalOver).isTrue()
    }

    @Test
    fun `경로 요약과 링크는 통계에 들어간 표본 중 가장 최근 표본의 것을 쓴다`() {
        // given — 도착 08:30. 07:30·08:00 슬롯은 쓰고(합격), 08:30 슬롯과 지금 측정은 쓰지 않는다
        val leg = fixtures.insertLeg(arriveTime = LocalTime.of(8, 30))
        val today = HomeTestFixtures.TODAY
        val kst = HomeTestFixtures.KST
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            date = today,
            minutes = 22,
            summary = "07:30 경로",
            landingUrl = "https://map.kakao.com/0730",
            measuredAt = today.atTime(7, 30).atZone(kst).toInstant(),
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0800",
            date = today,
            minutes = 23,
            summary = "08:00 경로",
            landingUrl = "https://map.kakao.com/0800",
            measuredAt = today.atTime(8, 0).atZone(kst).toInstant(),
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0830",
            date = today,
            minutes = 10,
            summary = "08:30 경로",
            landingUrl = "https://map.kakao.com/0830",
            measuredAt = today.atTime(8, 30).atZone(kst).toInstant(),
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "NOW",
            date = today,
            minutes = 21,
            summary = "지금 경로",
            landingUrl = "https://map.kakao.com/now",
            measuredAt = today.atTime(11, 0).atZone(kst).toInstant(),
        )

        // when
        val row = stat(leg)

        // then — 더 최근이라도 통계에 안 들어간 08:30·NOW 표본의 요약은 쓰지 않는다
        assertThat(row.summary).isEqualTo("08:00 경로")
        assertThat(row.landingUrl).isEqualTo("https://map.kakao.com/0800")
    }

    @Test
    fun `요금은 쓴 표본 요금의 중앙값을 반올림한 값이다`() {
        // given — 요금 중앙값 (1250 + 1301) ÷ 2 = 1275.5 → 1276. 요금 없는 표본은 중앙값에서 빠진다
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            minutes = listOf(22, 22, 22),
            fares = listOf(1250, null, 1301),
        )

        // when
        val row = stat(leg)

        // then
        assertThat(row.sampleCount).isEqualTo(3)
        assertThat(row.fareWon).isEqualTo(1276)
    }

    @Test
    fun `요금이 하나도 없으면 요금은 비어 있다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSlotSamples(leg.candidateId, leg.destinationId, slot = "0730", minutes = listOf(22, 22))

        // when
        val row = stat(leg)

        // then
        assertThat(row.fareWon).isNull()
    }

    @Test
    fun `표본이 하나도 없는 구간은 통상 시간·오차·요금·임시값이 비고 표본 수는 0이다`() {
        // given — 지금 측정도 없는 새 구간
        val leg = fixtures.insertLeg()

        // when
        val row = stat(leg)

        // then
        assertThat(row.candidateId).isEqualTo(leg.candidateId)
        assertThat(row.destinationId).isEqualTo(leg.destinationId)
        assertThat(row.minutes).isNull()
        assertThat(row.errorMinutes).isNull()
        assertThat(row.sampleCount).isZero()
        assertThat(row.confidence).isNull()
        assertThat(row.arrivalOver).isFalse()
        assertThat(row.minMinutes).isNull()
        assertThat(row.maxMinutes).isNull()
        assertThat(row.fareWon).isNull()
        assertThat(row.summary).isNull()
        assertThat(row.landingUrl).isNull()
        assertThat(row.tempMinutes).isNull()
        assertThat(row.tempFareWon).isNull()
        assertThat(row.tempSummary).isNull()
        assertThat(row.tempLandingUrl).isNull()
        assertThat(row.tempMeasuredAt).isNull()
    }

    @Test
    fun `자차 예측은 구간마다 가장 최근 PRED 표본 하나를 돌려준다`() {
        // given — PRED 2개(오래된 것·최근 것)와 그보다 최근의 대중교통 지금 측정 1개
        val leg = fixtures.insertLeg()
        val today = HomeTestFixtures.TODAY
        val kst = HomeTestFixtures.KST
        val older = today.minusDays(3).atTime(20, 0).atZone(kst).toInstant()
        val newest = today.minusDays(1).atTime(20, 0).atZone(kst).toInstant()
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            mode = "CAR",
            slot = "PRED",
            date = today.minusDays(5),
            minutes = 24,
            fareWon = 3400,
            summary = "예측-옛",
            measuredAt = older,
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            mode = "CAR",
            slot = "PRED",
            date = today.minusDays(1),
            minutes = 25,
            fareWon = 3529,
            summary = "예측-최근",
            landingUrl = "https://map.kakao.com/pred",
            measuredAt = newest,
            distanceM = 24200,
        )
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "NOW",
            date = today,
            minutes = 21,
            measuredAt = newest.plusSeconds(3600),
        )

        // when
        val predictions = repository.findLatestPredictions(leg.noteId)

        // then
        assertThat(predictions).hasSize(1)
        val predicted = predictions.single().prediction
        assertThat(predictions.single().candidateId).isEqualTo(leg.candidateId)
        assertThat(predictions.single().destinationId).isEqualTo(leg.destinationId)
        assertThat(predicted.minutes).isEqualTo(25)
        assertThat(predicted.fareWon).isEqualTo(3529)
        assertThat(predicted.distanceM).isEqualTo(24200)
        assertThat(predicted.summary).isEqualTo("예측-최근")
        assertThat(predicted.landingUrl).isEqualTo("https://map.kakao.com/pred")
        assertThat(predicted.measuredAt).isEqualTo(newest)
        assertThat(predicted.measuredDate).isEqualTo(today.minusDays(1))
    }

    @Test
    fun `노트의 자차 예측은 한 번에 구간별로 돌려준다 — 꺼진 목적지·다른 노트·PRED 가 아닌 표본은 섞이지 않는다`() {
        // given — 이 노트: 자차 구간 2개(각 PRED 2개) · 꺼진 목적지의 PRED · 출근 슬롯 표본. 다른 노트: PRED
        val noteId = fixtures.insertNote(title = "A")
        val c1 = fixtures.insertCandidate(noteId, name = "A1")
        val c2 = fixtures.insertCandidate(noteId, name = "A2")
        val d1 = fixtures.insertDestination(noteId, name = "본사")
        val d2 = fixtures.insertDestination(noteId, name = "꺼진 본사", enabled = false)
        val today = HomeTestFixtures.TODAY
        val kst = HomeTestFixtures.KST
        val older = today.minusDays(2).atTime(20, 0).atZone(kst).toInstant()
        val newer = today.minusDays(1).atTime(20, 0).atZone(kst).toInstant()
        fixtures.insertSample(
            c1,
            d1,
            mode = "CAR",
            slot = "PRED",
            date = today.minusDays(5),
            minutes = 24,
            measuredAt = older,
        )
        fixtures.insertSample(
            c1,
            d1,
            mode = "CAR",
            slot = "PRED",
            date = today.minusDays(1),
            minutes = 26,
            measuredAt = newer,
        )
        fixtures.insertSample(
            c2,
            d1,
            mode = "CAR",
            slot = "PRED",
            date = today.minusDays(1),
            minutes = 30,
            measuredAt = newer,
        )
        fixtures.insertSample(
            c1,
            d2,
            mode = "CAR",
            slot = "PRED",
            date = today.minusDays(1),
            minutes = 99,
            measuredAt = newer,
        )
        fixtures.insertSample(c1, d1, slot = "NOW", date = today, minutes = 98, measuredAt = newer.plusSeconds(60))
        fixtures.insertSample(c1, d1, slot = "0730", date = today, minutes = 97)
        val otherNote = fixtures.insertNote(title = "B")
        val otherCandidate = fixtures.insertCandidate(otherNote)
        val otherDestination = fixtures.insertDestination(otherNote)
        fixtures.insertSample(otherCandidate, otherDestination, mode = "CAR", slot = "PRED", date = today, minutes = 95)

        // when
        val predictions = repository.findLatestPredictions(noteId)

        // then — 구간당 하나, 값은 measured_at 이 가장 최근인 행
        val minutesByLeg = predictions.associate { (it.candidateId to it.destinationId) to it.prediction.minutes }
        assertThat(minutesByLeg).hasSize(2).containsEntry(c1 to d1, 26).containsEntry(c2 to d1, 30)
    }

    @Test
    fun `자차 예측이 없으면 빈 목록이다`() {
        // given — 출근 슬롯 표본만 있다
        val leg = fixtures.insertLeg()
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            date = HomeTestFixtures.TODAY,
            minutes = 22,
        )

        // when / then
        assertThat(repository.findLatestPredictions(leg.noteId)).isEmpty()
    }
}
