package com.scoophub.home

import com.scoophub.TestcontainersConfiguration
import com.scoophub.home.entity.HomeApiUsageEntity
import com.scoophub.home.entity.HomeApiUsageId
import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.entity.HomeLegSampleEntity
import com.scoophub.home.entity.HomeNoteEntity
import com.scoophub.home.repository.HomeApiUsageRepository
import com.scoophub.home.repository.HomeCandidateRepository
import com.scoophub.home.repository.HomeDestinationRepository
import com.scoophub.home.repository.HomeLegSampleRepository
import com.scoophub.home.repository.HomeNoteRepository
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.databind.json.JsonMapper
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime

/** home 엔티티 매핑 확인 — 저장 뒤 다시 읽어 모든 컬럼이 같은지 본다 (ddl-auto: none 이라 이 테스트가 유일한 검증이다) */
@SpringBootTest
@Import(TestcontainersConfiguration::class)
class HomeEntityTest @Autowired constructor(
    private val jdbcClient: JdbcClient,
    private val transactionTemplate: TransactionTemplate,
    private val jsonMapper: JsonMapper,
    private val noteRepository: HomeNoteRepository,
    private val destinationRepository: HomeDestinationRepository,
    private val candidateRepository: HomeCandidateRepository,
    private val sampleRepository: HomeLegSampleRepository,
    private val apiUsageRepository: HomeApiUsageRepository,
) {
    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)

    @BeforeEach
    fun clean() = fixtures.clean()

    @Test
    fun `home_note 를 저장하고 다시 읽으면 설정(JSONB)까지 같다`() {
        // given
        val note = HomeNoteEntity(
            title = "2026년 겨울 이사",
            weightTime = 0.5,
            weightCost = 0.3,
            weightHome = 0.2,
            budgetMonthlyWan = 150,
            settings = jsonMapper.readTree("""{"fuel_efficiency": 12, "fuel_price": 1750, "conversion_rate": 4.5}"""),
            lastOpenedAt = Instant.parse("2026-12-14T00:00:00Z"),
        )

        // when
        noteRepository.save(note)
        val loaded = noteRepository.findById(requireNotNull(note.id)).orElseThrow()

        // then
        assertThat(loaded.id).isEqualTo(note.id)
        assertThat(loaded.title).isEqualTo("2026년 겨울 이사")
        assertThat(loaded.weightTime).isEqualTo(0.5)
        assertThat(loaded.weightCost).isEqualTo(0.3)
        assertThat(loaded.weightHome).isEqualTo(0.2)
        assertThat(loaded.budgetMonthlyWan).isEqualTo(150)
        assertThat(loaded.settings).isEqualTo(note.settings)
        assertThat(loaded.lastOpenedAt).isEqualTo(Instant.parse("2026-12-14T00:00:00Z"))
        // 감사 필드는 DB 기본값으로 채워진다
        assertThat(loaded.createdAt).isNotNull()
        assertThat(loaded.updatedAt).isNotNull()
    }

    @Test
    fun `home_destination 를 저장하고 다시 읽으면 도착 시각·최대 시간·주차비까지 같다`() {
        // given
        val destination = HomeDestinationEntity(
            noteId = fixtures.insertNote(),
            name = "회사 A",
            placeName = "판교테크노밸리",
            address = "경기 성남시 분당구 판교역로 166",
            lat = 37.3948,
            lng = 127.1116,
            visitsPerWeek = 4,
            arriveTime = LocalTime.of(8, 30),
            maxMinutes = 60,
            mode = "CAR",
            parkingWon = 3000,
            enabled = false,
            sortOrder = 2,
        )

        // when
        destinationRepository.save(destination)
        val loaded = destinationRepository.findById(requireNotNull(destination.id)).orElseThrow()

        // then
        assertThat(loaded.noteId).isEqualTo(destination.noteId)
        assertThat(loaded.name).isEqualTo("회사 A")
        assertThat(loaded.placeName).isEqualTo("판교테크노밸리")
        assertThat(loaded.address).isEqualTo("경기 성남시 분당구 판교역로 166")
        assertThat(loaded.lat).isEqualTo(37.3948)
        assertThat(loaded.lng).isEqualTo(127.1116)
        assertThat(loaded.visitsPerWeek).isEqualTo(4)
        assertThat(loaded.arriveTime).isEqualTo(LocalTime.of(8, 30))
        assertThat(loaded.maxMinutes).isEqualTo(60)
        assertThat(loaded.mode).isEqualTo("CAR")
        assertThat(loaded.parkingWon).isEqualTo(3000)
        assertThat(loaded.enabled).isFalse()
        assertThat(loaded.sortOrder).isEqualTo(2)
        assertThat(loaded.createdAt).isNotNull()
        assertThat(loaded.updatedAt).isNotNull()
    }

    @Test
    fun `home_candidate 를 저장하고 다시 읽으면 보증금·월세·관리비(만원)와 메모까지 같다`() {
        // given
        val candidate = HomeCandidateEntity(
            noteId = fixtures.insertNote(),
            name = "서초 반포동 빌라",
            kind = "빌라",
            placeName = "반포동 일동미라주",
            address = "서울 서초구 반포동",
            lat = 37.5042,
            lng = 126.9957,
            depositWan = 5000,
            rentWan = 60,
            feeWan = 10,
            homeScore = 3.5,
            memo = "남향, 2024년 준공",
            sortOrder = 1,
        )

        // when
        candidateRepository.save(candidate)
        val loaded = candidateRepository.findById(requireNotNull(candidate.id)).orElseThrow()

        // then
        assertThat(loaded.noteId).isEqualTo(candidate.noteId)
        assertThat(loaded.name).isEqualTo("서초 반포동 빌라")
        assertThat(loaded.kind).isEqualTo("빌라")
        assertThat(loaded.placeName).isEqualTo("반포동 일동미라주")
        assertThat(loaded.address).isEqualTo("서울 서초구 반포동")
        assertThat(loaded.lat).isEqualTo(37.5042)
        assertThat(loaded.lng).isEqualTo(126.9957)
        assertThat(loaded.depositWan).isEqualTo(5000)
        assertThat(loaded.rentWan).isEqualTo(60)
        assertThat(loaded.feeWan).isEqualTo(10)
        assertThat(loaded.homeScore).isEqualTo(3.5)
        assertThat(loaded.memo).isEqualTo("남향, 2024년 준공")
        assertThat(loaded.sortOrder).isEqualTo(1)
        assertThat(loaded.createdAt).isNotNull()
        assertThat(loaded.updatedAt).isNotNull()
    }

    @Test
    fun `home_leg_sample 을 저장하고 다시 읽으면 측정일·시각·요금·거리·환승·요약까지 같다`() {
        // given
        val leg = fixtures.insertLeg()
        val sample = HomeLegSampleEntity(
            candidateId = leg.candidateId,
            destinationId = leg.destinationId,
            mode = "TRANSIT",
            slot = "0800",
            measuredDate = LocalDate.of(2026, 12, 14),
            minutes = 22,
            fareWon = 1250,
            distanceM = 12300,
            transfers = 1,
            summary = "버스 1회(도보 4분)",
            landingUrl = "https://map.kakao.com/link/byroute/sample",
            provider = "kakao",
            measuredAt = Instant.parse("2026-12-13T23:00:00Z"),
        )

        // when
        sampleRepository.save(sample)
        val loaded = sampleRepository.findById(requireNotNull(sample.id)).orElseThrow()

        // then
        assertThat(loaded.candidateId).isEqualTo(leg.candidateId)
        assertThat(loaded.destinationId).isEqualTo(leg.destinationId)
        assertThat(loaded.mode).isEqualTo("TRANSIT")
        assertThat(loaded.slot).isEqualTo("0800")
        assertThat(loaded.measuredDate).isEqualTo(LocalDate.of(2026, 12, 14))
        assertThat(loaded.minutes).isEqualTo(22)
        assertThat(loaded.fareWon).isEqualTo(1250)
        assertThat(loaded.distanceM).isEqualTo(12300)
        assertThat(loaded.transfers).isEqualTo(1)
        assertThat(loaded.summary).isEqualTo("버스 1회(도보 4분)")
        assertThat(loaded.landingUrl).isEqualTo("https://map.kakao.com/link/byroute/sample")
        assertThat(loaded.provider).isEqualTo("kakao")
        assertThat(loaded.measuredAt).isEqualTo(Instant.parse("2026-12-13T23:00:00Z"))
    }

    @Test
    fun `후보지를 JPA 저장소로 지우면 그 구간의 표본도 지워진다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            date = HomeTestFixtures.TODAY,
            minutes = 22,
        )
        val otherCandidateId = fixtures.insertCandidate(leg.noteId, name = "다른 후보지")
        fixtures.insertSample(
            otherCandidateId,
            leg.destinationId,
            slot = "0730",
            date = HomeTestFixtures.TODAY,
            minutes = 30,
        )

        // when — 위치가 바뀌면 그 구간의 표본을 지운다 (HomeNoteService 가 쓰는 경로)
        candidateRepository.deleteById(leg.candidateId)

        // then — FK ON DELETE CASCADE. 다른 후보지의 표본은 남는다
        assertThat(fixtures.countCandidates()).isEqualTo(1)
        assertThat(fixtures.countSamples()).isEqualTo(1)
        val keptCandidateId = jdbcClient.sql(
            "SELECT candidate_id FROM home_leg_sample",
        ).query(Long::class.java).single()
        assertThat(keptCandidateId).isEqualTo(otherCandidateId)
    }

    @Test
    fun `목적지를 JPA 저장소로 지우면 그 구간의 표본도 지워진다`() {
        // given
        val leg = fixtures.insertLeg()
        fixtures.insertSample(
            leg.candidateId,
            leg.destinationId,
            slot = "0730",
            date = HomeTestFixtures.TODAY,
            minutes = 22,
        )

        // when
        destinationRepository.deleteById(leg.destinationId)

        // then — FK ON DELETE CASCADE
        assertThat(fixtures.countDestinations()).isZero()
        assertThat(fixtures.countSamples()).isZero()
        assertThat(fixtures.countCandidates()).isEqualTo(1)
    }

    @Test
    fun `home_api_usage 를 저장하고 다시 읽으면 복합키(날짜·API 종류)로 찾아진다`() {
        // given
        val usageDate = LocalDate.of(2026, 12, 14)
        apiUsageRepository.save(HomeApiUsageEntity(usageDate = usageDate, apiKind = "transit", callCount = 7))

        // when
        val loaded = apiUsageRepository.findById(HomeApiUsageId(usageDate, "transit")).orElseThrow()
        val missing = apiUsageRepository.findById(HomeApiUsageId(usageDate, "navi"))

        // then
        assertThat(loaded.usageDate).isEqualTo(usageDate)
        assertThat(loaded.apiKind).isEqualTo("transit")
        assertThat(loaded.callCount).isEqualTo(7)
        assertThat(missing).isEmpty()
    }
}
