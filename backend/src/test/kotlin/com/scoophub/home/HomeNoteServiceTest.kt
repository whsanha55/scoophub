package com.scoophub.home

import com.ninjasquad.springmockk.MockkBean
import com.scoophub.TestcontainersConfiguration
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.external.kakao.KakaoNaviClient
import com.scoophub.external.kakao.KakaoTransitClient
import com.scoophub.home.dto.HomeCandidateRequest
import com.scoophub.home.dto.HomeDestinationRequest
import com.scoophub.home.dto.HomeNoteRequest
import com.scoophub.home.dto.HomeSettingsRequest
import com.scoophub.home.repository.HomeNoteRepository
import com.scoophub.home.service.HomeNoteService
import com.scoophub.home.vo.HomeSettings
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.data.repository.findByIdOrNull
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.server.ResponseStatusException
import java.sql.Timestamp
import java.time.Instant
import java.time.LocalTime

/**
 * 비교 노트·목적지·후보지 CRUD 와 규칙(검증·설정 기본값·표본 삭제).
 * 카카오 클라이언트 목은 컨트롤러·측정 테스트와 같은 컨텍스트를 쓰기 위해 선언만 해 둔다 — 이 클래스에서 부르지 않는다
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration::class, HomeClockConfig::class)
class HomeNoteServiceTest @Autowired constructor(
    private val noteService: HomeNoteService,
    private val noteRepository: HomeNoteRepository,
    private val jdbcClient: JdbcClient,
    transactionTemplate: TransactionTemplate,
    private val clock: MutableClock,
) {
    @MockkBean
    private lateinit var localClient: KakaoLocalClient

    @MockkBean
    private lateinit var transitClient: KakaoTransitClient

    @MockkBean
    private lateinit var naviClient: KakaoNaviClient

    private val fixtures = HomeTestFixtures(jdbcClient, transactionTemplate)

    /** 2026-12-15(화) 08:30 KST — 출근 슬롯 안의 평일 아침 */
    private val fixedNow: Instant = Instant.parse("2026-12-14T23:30:00Z")

    @BeforeEach
    fun setUp() {
        fixtures.clean()
        clock.fix(fixedNow)
    }

    @AfterEach
    fun tearDown() {
        clock.flow()
    }

    private fun noteRow(noteId: Long) = requireNotNull(noteRepository.findByIdOrNull(noteId))

    private fun createNote(title: String = "노트"): Long =
        requireNotNull(noteService.create(HomeNoteRequest(title = title)).id)

    private fun createDestination(noteId: Long, request: HomeDestinationRequest): Long =
        requireNotNull(noteService.addDestination(noteId, request).destination.id)

    private fun createCandidate(noteId: Long, request: HomeCandidateRequest): Long =
        requireNotNull(noteService.addCandidate(noteId, request).candidate.id)

    private fun candidateRequest(name: String = "후보") = HomeCandidateRequest(
        name = name,
        lat = 37.4012,
        lng = 127.1082,
    )

    private fun destinationRequest(name: String = "회사") =
        HomeDestinationRequest(name = name, lat = 37.3948, lng = 127.1116, arriveTime = LocalTime.of(8, 30))

    // ── 노트 ──────────────────────────────────────────────────────────────

    @Test
    fun `제목만 넣어 노트를 만들면 기본 설정으로 저장한다`() {
        // when
        val noteId = createNote("2026년 겨울 이사")

        // then — 생성 직후에는 아직 연 적이 없다 (조회할 때 last_opened_at 이 채워진다)
        val saved = noteRow(noteId)
        assertThat(saved.title).isEqualTo("2026년 겨울 이사")
        assertThat(saved.lastOpenedAt).isNull()
        val settings = HomeSettings.from(saved.settings)
        assertThat(settings.fuelEfficiency).isEqualTo(12.0)
        assertThat(settings.fuelPrice).isEqualTo(1750)
    }

    @Test
    fun `노트를 만들 때 설정을 함께 넣으면 그대로 저장한다`() {
        // when
        val noteId = requireNotNull(
            noteService.create(
                HomeNoteRequest(
                    title = " 내년 이사 ",
                    settings = HomeSettingsRequest(fuelEfficiency = 10.5, fuelPrice = 1800),
                ),
            ).id,
        )

        // then — 제목은 앞뒤 공백을 덜어 저장한다
        val saved = noteRow(noteId)
        assertThat(saved.title).isEqualTo("내년 이사")
        val settings = HomeSettings.from(saved.settings)
        assertThat(settings.fuelEfficiency).isEqualTo(10.5)
        assertThat(settings.fuelPrice).isEqualTo(1800)
    }

    @Test
    fun `설정을 일부만 넣으면 그 키만 저장하고 나머지는 기본값이다`() {
        // when — 연비는 빼고 유류비만 바꾼다
        val noteId =
            requireNotNull(
                noteService.create(HomeNoteRequest(title = "A", settings = HomeSettingsRequest(fuelPrice = 2000))).id,
            )

        // then — 저장된 JSON 에는 보낸 키만 있다
        val stored = noteRow(noteId).settings
        assertThat(stored.size()).isEqualTo(1)
        assertThat(stored.has("fuel_price")).isTrue()
        assertThat(stored.has("fuel_efficiency")).isFalse()
        val settings = HomeSettings.from(stored)
        assertThat(settings.fuelEfficiency).isEqualTo(12.0)
        assertThat(settings.fuelPrice).isEqualTo(2000)
    }

    @Test
    fun `노트 목록은 최신 순이고 목적지·후보지 수를 함께 준다`() {
        // given
        val olderId = createNote("옛 노트")
        val newerId = createNote("새 노트")
        fixtures.insertDestination(olderId, name = "회사")
        fixtures.insertCandidate(olderId, name = "A1")
        fixtures.insertCandidate(olderId, name = "A2")

        // when
        val summaries = noteService.findAll()

        // then — 목적지·후보지가 없는 노트도 0 으로 세어 준다
        assertThat(summaries.map { it.note.title }).containsExactly("새 노트", "옛 노트")
        val oldSummary = summaries[1]
        assertThat(oldSummary.note.id).isEqualTo(olderId)
        assertThat(oldSummary.destinationCount).isEqualTo(1)
        assertThat(oldSummary.candidateCount).isEqualTo(2)
        assertThat(summaries[0].destinationCount).isZero()
        assertThat(summaries[0].candidateCount).isZero()
    }

    @Test
    fun `노트를 조회하면 last_opened_at 을 지금 시각으로 갱신한다`() {
        // given
        val noteId = createNote()

        // when
        val detail = noteService.getDetail(noteId)

        // then
        assertThat(detail.note.lastOpenedAt).isEqualTo(fixedNow)
        assertThat(noteRow(noteId).lastOpenedAt).isEqualTo(fixedNow)
    }

    @Test
    fun `오래전에 연 노트를 다시 열면 last_opened_at 이 다시 갱신된다`() {
        // given — 13일 전에 연 노트
        val noteId = createNote()
        val opened13DaysAgo = Instant.parse("2026-12-02T00:00:00Z")
        jdbcClient.sql("UPDATE home_note SET last_opened_at = :at WHERE id = :id")
            .param("at", Timestamp.from(opened13DaysAgo))
            .param("id", noteId)
            .update()

        // when
        noteService.getDetail(noteId)

        // then
        assertThat(noteRow(noteId).lastOpenedAt).isEqualTo(fixedNow)
    }

    @Test
    fun `노트 상세는 노트와 목적지·후보지·구간 통계를 함께 준다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest("회사"))
        val candidateId = createCandidate(noteId, candidateRequest("판교 백현동 아파트"))

        // when
        val detail = noteService.getDetail(noteId)

        // then — 구간(후보지 × 켜진 목적지)마다 통계 행이 하나 있다 (표본이 없어도)
        assertThat(detail.note.id).isEqualTo(noteId)
        assertThat(detail.destinations.map { it.name }).containsExactly("회사")
        assertThat(detail.candidates.map { it.name }).containsExactly("판교 백현동 아파트")
        assertThat(detail.stats).hasSize(1)
        assertThat(detail.stats[0].candidateId).isEqualTo(candidateId)
        assertThat(detail.stats[0].destinationId).isEqualTo(destinationId)
        assertThat(detail.stats[0].mode).isEqualTo("TRANSIT")
        assertThat(detail.stats[0].prediction).isNull()
    }

    @Test
    fun `노트 상세는 자차 구간마다 그 구간의 최신 예측을 보여준다`() {
        // given — 자차 목적지 1개 · 후보지 2개. 구간마다 PRED 2개(옛·최근)
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest().copy(mode = "CAR"))
        val c1 = createCandidate(noteId, candidateRequest("A1"))
        val c2 = createCandidate(noteId, candidateRequest("A2"))
        val today = HomeTestFixtures.TODAY
        val kst = HomeTestFixtures.KST
        val older = today.minusDays(2).atTime(20, 0).atZone(kst).toInstant()
        val newer = today.minusDays(1).atTime(20, 0).atZone(kst).toInstant()
        fixtures.insertSample(
            c1,
            destinationId,
            slot = "PRED",
            date = today.minusDays(5),
            minutes = 24,
            mode = "CAR",
            measuredAt = older,
        )
        fixtures.insertSample(
            c1,
            destinationId,
            slot = "PRED",
            date = today,
            minutes = 25,
            mode = "CAR",
            measuredAt = newer,
        )
        fixtures.insertSample(
            c2,
            destinationId,
            slot = "PRED",
            date = today.minusDays(5),
            minutes = 30,
            mode = "CAR",
            measuredAt = older,
        )
        fixtures.insertSample(
            c2,
            destinationId,
            slot = "PRED",
            date = today,
            minutes = 31,
            mode = "CAR",
            measuredAt = newer,
        )

        // when
        val stats = noteService.getDetail(noteId).stats

        // then — 구간끼리 섞이지 않고 각각 가장 최근 값이다
        assertThat(stats.map { it.candidateId to it.prediction?.minutes }).containsExactly(c1 to 25, c2 to 31)
    }

    @Test
    fun `노트 PATCH 는 보낸 필드만 바꾸고 보내지 않은 필드는 그대로 둔다`() {
        // given
        val noteId = requireNotNull(
            noteService.create(
                HomeNoteRequest(
                    title = "원래 제목",
                    settings = HomeSettingsRequest(fuelPrice = 2000),
                ),
            ).id,
        )

        // when — 제목과, 설정은 연비만 바꾼다
        noteService.patch(
            noteId,
            HomeNoteRequest(
                title = "바꾼 제목",
                settings = HomeSettingsRequest(fuelEfficiency = 10.0),
            ),
            // PATCH 본문에 있던 키 (snake_case) — settings 안의 키는 "settings.<키>" 다
            setOf("title", "settings", "settings.fuel_efficiency"),
        )

        // then — 유류비는 그대로다
        val saved = noteRow(noteId)
        assertThat(saved.title).isEqualTo("바꾼 제목")
        val settings = HomeSettings.from(saved.settings)
        assertThat(settings.fuelEfficiency).isEqualTo(10.0)
        assertThat(settings.fuelPrice).isEqualTo(2000)
    }

    @Test
    fun `노트 PATCH 에 null 이 실린 키를 보내면 그 값을 지운다 — 없을 수 없는 값은 거절한다`() {
        // given
        val noteId = requireNotNull(
            noteService.create(
                HomeNoteRequest(
                    title = "A",
                    settings = HomeSettingsRequest(fuelEfficiency = 10.0, fuelPrice = 2000),
                ),
            ).id,
        )

        // when — 유류비만 null 로 보낸다 (연비는 보내지 않았다)
        noteService.patch(
            noteId,
            HomeNoteRequest(settings = HomeSettingsRequest(fuelPrice = null)),
            setOf("settings", "settings.fuel_price"),
        )

        // then — 유류비만 기본값으로 돌아간다
        val settings = HomeSettings.from(noteRow(noteId).settings)
        assertThat(settings.fuelPrice).isEqualTo(1750)
        assertThat(settings.fuelEfficiency).isEqualTo(10.0)

        // 없을 수 없는 값에 null 을 보내면 현재 값으로 덮지 않고 거절한다
        assertBadRequest { noteService.patch(noteId, HomeNoteRequest(title = null), setOf("title")) }
    }

    @Test
    fun `노트를 지우면 목적지·후보지·표본도 함께 지워진다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest())
        val candidateId = createCandidate(noteId, candidateRequest())
        fixtures.insertSample(candidateId, destinationId, slot = "0730", date = HomeTestFixtures.TODAY, minutes = 22)

        // when
        noteService.delete(noteId)

        // then — FK ON DELETE CASCADE
        assertThat(fixtures.countNotes()).isZero()
        assertThat(fixtures.countDestinations()).isZero()
        assertThat(fixtures.countCandidates()).isZero()
        assertThat(fixtures.countSamples()).isZero()
    }

    @Test
    fun `없는 노트는 404 다`() {
        assertStatus(HttpStatus.NOT_FOUND) { noteService.getDetail(999L) }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.patch(999L, HomeNoteRequest(title = "바꿈"), setOf("title")) }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.delete(999L) }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.findStats(999L) }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.addDestination(999L, destinationRequest()) }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.addCandidate(999L, candidateRequest()) }
    }

    // ── 검증 ──────────────────────────────────────────────────────────────

    private fun assertStatus(status: HttpStatus, block: () -> Unit) {
        val exception = assertThrows<ResponseStatusException> { block() }
        assertThat(exception.statusCode).isEqualTo(status)
    }

    private fun assertBadRequest(block: () -> Unit) = assertStatus(HttpStatus.BAD_REQUEST, block)

    @Test
    fun `제목이 비었거나 100자를 넘으면 400`() {
        assertBadRequest { noteService.create(HomeNoteRequest(title = "   ")) }
        assertBadRequest { noteService.create(HomeNoteRequest()) }
        assertBadRequest { noteService.create(HomeNoteRequest(title = "가".repeat(101))) }
    }

    @Test
    fun `설정값이 범위를 벗어나면 400`() {
        assertBadRequest {
            noteService.create(HomeNoteRequest(title = "A", settings = HomeSettingsRequest(fuelEfficiency = 0.0)))
        }
        assertBadRequest {
            noteService.create(HomeNoteRequest(title = "A", settings = HomeSettingsRequest(fuelPrice = -1)))
        }
    }

    // ── 목적지 ────────────────────────────────────────────────────────────

    @Test
    fun `목적지를 이름·좌표·도착 시각만 넣어 등록하면 나머지는 기본값이다`() {
        // given
        val noteId = createNote()

        // when
        val destination = noteService.addDestination(noteId, destinationRequest("회사")).destination

        // then
        assertThat(destination.noteId).isEqualTo(noteId)
        assertThat(destination.name).isEqualTo("회사")
        assertThat(destination.placeName).isEmpty()
        assertThat(destination.address).isEmpty()
        assertThat(destination.visitsPerWeek).isEqualTo(5)
        assertThat(destination.arriveTime).isEqualTo(LocalTime.of(8, 30))
        assertThat(destination.maxMinutes).isNull()
        assertThat(destination.mode).isEqualTo("TRANSIT")
        assertThat(destination.parkingWon).isNull()
        assertThat(destination.enabled).isTrue()
        assertThat(destination.sortOrder).isZero()
    }

    @Test
    fun `목적지 PATCH 는 보낸 필드만 바꾼다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(
            noteId,
            HomeDestinationRequest(
                name = "회사",
                placeName = "판교테크노밸리",
                lat = 37.3948,
                lng = 127.1116,
                visitsPerWeek = 3,
                arriveTime = LocalTime.of(9, 0),
                mode = "CAR",
                parkingWon = 3000,
                enabled = false,
            ),
        )

        // when — 방문 횟수·주차비·사용 여부만
        noteService.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(visitsPerWeek = 4, parkingWon = 5000, enabled = true),
            setOf("visits_per_week", "parking_won", "enabled"),
        )

        // then — 나머지는 그대로다
        val saved = jdbcClient.sql(
            """
            SELECT name, place_name, lat, lng, visits_per_week, arrive_time, mode, parking_won, max_minutes, enabled, sort_order
            FROM home_destination
            WHERE id = :id
            """,
        )
            .param("id", destinationId)
            .query { rs, _ ->
                listOf<Any?>(
                    rs.getString("name"),
                    rs.getString("place_name"),
                    rs.getDouble("lat"),
                    rs.getDouble("lng"),
                    rs.getInt("visits_per_week"),
                    rs.getTime("arrive_time").toLocalTime().toString(),
                    rs.getString("mode"),
                    rs.getObject("parking_won") as Int?,
                    rs.getObject("max_minutes") as Int?,
                    rs.getBoolean("enabled"),
                    rs.getInt("sort_order"),
                )
            }
            .single()
        assertThat(saved).containsExactly("회사", "판교테크노밸리", 37.3948, 127.1116, 4, "09:00", "CAR", 5000, null, true, 0)
    }

    @Test
    fun `목적지 PATCH 에 null 이 실린 키를 보내면 선택 입력을 지운다 — 없을 수 없는 값은 거절한다`() {
        // given — 최대 허용 시간·주차비를 넣어 둔다
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest())
        noteService.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(maxMinutes = 60, parkingWon = 3000),
            setOf("max_minutes", "parking_won"),
        )

        // when — 최대 허용 시간만 null 로 보낸다
        noteService.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(maxMinutes = null),
            setOf("max_minutes"),
        )

        // then — 그 값만 비고 주차비는 남는다
        assertThat(destinationOptionalValues(destinationId)).containsExactly(null, 3000)

        // 없을 수 없는 값에 null 을 보내면 현재 값으로 덮지 않고 거절한다
        assertBadRequest {
            noteService.patchDestination(noteId, destinationId, HomeDestinationRequest(name = null), setOf("name"))
        }
        assertBadRequest {
            noteService.patchDestination(noteId, destinationId, HomeDestinationRequest(lat = null), setOf("lat"))
        }
        assertBadRequest {
            noteService.patchDestination(noteId, destinationId, HomeDestinationRequest(mode = null), setOf("mode"))
        }
    }

    private fun destinationOptionalValues(destinationId: Long): List<Any?> = jdbcClient.sql(
        "SELECT max_minutes, parking_won FROM home_destination WHERE id = :id",
    )
        .param("id", destinationId)
        .query { rs, _ -> listOf(rs.getObject("max_minutes"), rs.getObject("parking_won")) }
        .single()

    @Test
    fun `목적지를 지우면 그 구간의 표본도 지워진다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest())
        val candidateId = createCandidate(noteId, candidateRequest())
        fixtures.insertSample(candidateId, destinationId, slot = "0730", date = HomeTestFixtures.TODAY, minutes = 22)

        // when
        noteService.deleteDestination(noteId, destinationId)

        // then
        assertThat(fixtures.countDestinations()).isZero()
        assertThat(fixtures.countSamples()).isZero()
        assertThat(fixtures.countCandidates()).isEqualTo(1)
    }

    @Test
    fun `목적지의 좌표를 바꾸면 그 목적지의 표본만 지운다`() {
        // given — 목적지 2개 · 후보지 2개. 표본은 (C1,D1) 3종, (C1,D2), (C2,D1)
        val noteId = createNote()
        val d1 = createDestination(noteId, destinationRequest("회사 A"))
        val d2 = createDestination(noteId, destinationRequest("본사"))
        val c1 = createCandidate(noteId, candidateRequest("A1"))
        val c2 = createCandidate(noteId, candidateRequest("A2"))
        val today = HomeTestFixtures.TODAY
        fixtures.insertSample(c1, d1, slot = "0730", date = today, minutes = 22)
        fixtures.insertSample(c1, d1, slot = "NOW", date = today, minutes = 21)
        fixtures.insertSample(c1, d1, slot = "PRED", date = today, minutes = 20, mode = "CAR")
        fixtures.insertSample(c1, d2, slot = "0730", date = today, minutes = 33)
        fixtures.insertSample(c2, d1, slot = "0730", date = today, minutes = 25)

        // when — D1 의 좌표를 옮긴다 (수단과 무관하게 다른 장소의 값이 되므로 다시 잰다)
        val change =
            noteService.patchDestination(
                noteId,
                d1,
                HomeDestinationRequest(lat = 37.5, lng = 127.1),
                setOf("lat", "lng"),
            )

        // then — 다른 장소의 값이 된 D1 구간의 표본만 지워진다
        assertThat(fixtures.countSamples()).isEqualTo(1)
        val kept = jdbcClient.sql("SELECT candidate_id, destination_id FROM home_leg_sample").query { rs, _ ->
            rs.getLong("candidate_id") to rs.getLong("destination_id")
        }.single()
        assertThat(kept).isEqualTo(c1 to d2)
        assertThat(change.refreshNeeded).isTrue()
    }

    @Test
    fun `목적지의 이름·방문 횟수를 바꾸면 표본을 지우지 않는다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest("회사"))
        val candidateId = createCandidate(noteId, candidateRequest())
        fixtures.insertSample(candidateId, destinationId, slot = "0730", date = HomeTestFixtures.TODAY, minutes = 22)

        // when
        val change = noteService.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(name = "본사", visitsPerWeek = 3),
            setOf("name", "visits_per_week"),
        )

        // then — 같은 좌표라 같은 장소의 값이다
        assertThat(fixtures.countSamples()).isEqualTo(1)
        assertThat(change.refreshNeeded).isFalse()
    }

    @Test
    fun `목적지의 수단을 바꾸면 그 목적지의 표본을 지운다`() {
        // given — 대중교통 목적지에 대중교통·자차 표본
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest("회사"))
        val candidateId = createCandidate(noteId, candidateRequest())
        val today = HomeTestFixtures.TODAY
        fixtures.insertSample(candidateId, destinationId, slot = "0730", date = today, minutes = 22)
        fixtures.insertSample(candidateId, destinationId, slot = "NOW", date = today, minutes = 21)
        fixtures.insertSample(candidateId, destinationId, slot = "PRED", date = today, minutes = 20, mode = "CAR")

        // when — 자차로 바꾼다
        val change = noteService.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(mode = "CAR", parkingWon = 3000),
            setOf("mode", "parking_won"),
        )

        // then — 좌표는 그대로지만 다른 측정이 된다. 자차 구간이라 예측을 다시 받아야 한다
        assertThat(fixtures.countSamples()).isZero()
        assertThat(change.destination.mode).isEqualTo("CAR")
        assertThat(change.refreshNeeded).isTrue()
    }

    @Test
    fun `자차 목적지를 대중교통으로 바꾸면 표본을 지우고 대중교통으로 다시 잰다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(
            noteId,
            HomeDestinationRequest(
                name = "회사",
                lat = 37.3948,
                lng = 127.1116,
                arriveTime = LocalTime.of(8, 30),
                mode = "CAR",
            ),
        )
        val candidateId = createCandidate(noteId, candidateRequest())
        fixtures.insertSample(
            candidateId,
            destinationId,
            slot = "PRED",
            date = HomeTestFixtures.TODAY,
            minutes = 20,
            mode = "CAR",
        )

        // when
        val change =
            noteService.patchDestination(noteId, destinationId, HomeDestinationRequest(mode = "TRANSIT"), setOf("mode"))

        // then — 좌표는 그대로지만 다른 측정이 된다 (자차 예측 → 대중교통 지금 측정)
        assertThat(fixtures.countSamples()).isZero()
        assertThat(change.destination.mode).isEqualTo("TRANSIT")
        assertThat(change.refreshNeeded).isTrue()
    }

    @Test
    fun `대중교통 목적지의 도착 시각을 바꾸면 표본은 두고 다시 재지도 않는다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest())
        val candidateId = createCandidate(noteId, candidateRequest())
        fixtures.insertSample(candidateId, destinationId, slot = "NOW", date = HomeTestFixtures.TODAY, minutes = 21)

        // when — 지금 측정값은 도착 시각과 무관하다 (대중교통 API 는 출발 시각을 받지 못한다)
        val change =
            noteService.patchDestination(
                noteId,
                destinationId,
                HomeDestinationRequest(arriveTime = LocalTime.of(9, 0)),
                setOf("arrive_time"),
            )

        // then
        assertThat(fixtures.countSamples()).isEqualTo(1)
        assertThat(change.refreshNeeded).isFalse()
    }

    @Test
    fun `자차 목적지의 도착 시각을 바꾸면 표본은 두고 자차 예측을 다시 받는다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(
            noteId,
            HomeDestinationRequest(
                name = "회사",
                lat = 37.3948,
                lng = 127.1116,
                arriveTime = LocalTime.of(8, 30),
                mode = "CAR",
            ),
        )
        val candidateId = createCandidate(noteId, candidateRequest())
        fixtures.insertSample(
            candidateId,
            destinationId,
            slot = "PRED",
            date = HomeTestFixtures.TODAY,
            minutes = 20,
            mode = "CAR",
        )

        // when — 출발 시각이 달라지므로 예측값이 달라질 수 있다 (측정값 자체는 좌표·수단이 같아 유효)
        val change = noteService.patchDestination(
            noteId,
            destinationId,
            HomeDestinationRequest(arriveTime = LocalTime.of(9, 0)),
            setOf("arrive_time"),
        )

        // then
        assertThat(fixtures.countSamples()).isEqualTo(1)
        assertThat(change.refreshNeeded).isTrue()
    }

    @Test
    fun `후보지의 좌표를 바꾸면 그 후보지의 표본만 지운다`() {
        // given — 후보지 2개 · 목적지 2개. 표본은 (C1,D1), (C1,D2), (C2,D1)
        val noteId = createNote()
        val d1 = createDestination(noteId, destinationRequest("회사 A"))
        val d2 = createDestination(noteId, destinationRequest("본사"))
        val c1 = createCandidate(noteId, candidateRequest("A1"))
        val c2 = createCandidate(noteId, candidateRequest("A2"))
        val today = HomeTestFixtures.TODAY
        fixtures.insertSample(c1, d1, slot = "0730", date = today, minutes = 22)
        fixtures.insertSample(c1, d2, slot = "NOW", date = today, minutes = 33)
        fixtures.insertSample(c2, d1, slot = "0730", date = today, minutes = 25)

        // when — C1 의 좌표를 옮긴다
        val change = noteService.patchCandidate(
            noteId,
            c1,
            HomeCandidateRequest(lat = 37.5, lng = 127.1),
            setOf("lat", "lng"),
        )

        // then
        assertThat(fixtures.countSamples()).isEqualTo(1)
        val kept = jdbcClient.sql("SELECT candidate_id, destination_id FROM home_leg_sample").query { rs, _ ->
            rs.getLong("candidate_id") to rs.getLong("destination_id")
        }.single()
        assertThat(kept).isEqualTo(c2 to d1)
        assertThat(change.refreshNeeded).isTrue()
    }

    @Test
    fun `후보지의 이름·메모를 바꾸면 표본을 지우지 않는다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest())
        val candidateId = createCandidate(noteId, candidateRequest())
        fixtures.insertSample(candidateId, destinationId, slot = "0730", date = HomeTestFixtures.TODAY, minutes = 22)

        // when
        val change = noteService.patchCandidate(
            noteId,
            candidateId,
            HomeCandidateRequest(name = "바꾼 이름", memo = "남향"),
            setOf("name", "memo"),
        )

        // then
        assertThat(fixtures.countSamples()).isEqualTo(1)
        assertThat(change.candidate.name).isEqualTo("바꾼 이름")
        assertThat(change.candidate.memo).isEqualTo("남향")
        assertThat(change.refreshNeeded).isFalse()
    }

    @Test
    fun `다른 노트의 목적지 id 나 없는 id 로는 404 다`() {
        // given
        val noteA = createNote("A")
        val noteB = createNote("B")
        val destinationOfB = createDestination(noteB, destinationRequest())

        // when / then
        assertStatus(HttpStatus.NOT_FOUND) {
            noteService.patchDestination(noteA, destinationOfB, destinationRequest("바꿈"), setOf("name"))
        }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.deleteDestination(noteA, destinationOfB) }
        assertStatus(HttpStatus.NOT_FOUND) {
            noteService.patchDestination(noteA, 999L, destinationRequest("바꿈"), setOf("name"))
        }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.deleteDestination(noteA, 999L) }
    }

    @Test
    fun `목적지 등록 검증 — 이름·장소·좌표·방문 횟수·도착 시각·수단`() {
        // given
        val noteId = createNote()
        fun request(
            name: String? = "회사",
            placeName: String? = "",
            address: String? = "",
            lat: Double? = 37.3948,
            lng: Double? = 127.1116,
            visitsPerWeek: Int? = 5,
            arriveTime: LocalTime? = LocalTime.of(8, 30),
            maxMinutes: Int? = null,
            mode: String? = "TRANSIT",
            parkingWon: Int? = null,
        ) = HomeDestinationRequest(
            name = name,
            placeName = placeName,
            address = address,
            lat = lat,
            lng = lng,
            visitsPerWeek = visitsPerWeek,
            arriveTime = arriveTime,
            maxMinutes = maxMinutes,
            mode = mode,
            parkingWon = parkingWon,
        )

        // when / then
        assertBadRequest { noteService.addDestination(noteId, request(name = " ")) }
        assertBadRequest { noteService.addDestination(noteId, request(name = null)) }
        assertBadRequest { noteService.addDestination(noteId, request(name = "가".repeat(101))) }
        assertBadRequest { noteService.addDestination(noteId, request(placeName = "가".repeat(201))) }
        assertBadRequest { noteService.addDestination(noteId, request(address = "가".repeat(201))) }
        assertBadRequest { noteService.addDestination(noteId, request(lat = null)) }
        assertBadRequest { noteService.addDestination(noteId, request(lng = null)) }
        assertBadRequest { noteService.addDestination(noteId, request(lat = 32.9)) }
        assertBadRequest { noteService.addDestination(noteId, request(lat = 39.1)) }
        assertBadRequest { noteService.addDestination(noteId, request(lng = 123.9)) }
        assertBadRequest { noteService.addDestination(noteId, request(lng = 133.1)) }
        assertBadRequest { noteService.addDestination(noteId, request(visitsPerWeek = 0)) }
        assertBadRequest { noteService.addDestination(noteId, request(visitsPerWeek = 8)) }
        assertBadRequest { noteService.addDestination(noteId, request(arriveTime = null)) }
        assertBadRequest { noteService.addDestination(noteId, request(maxMinutes = -1)) }
        assertBadRequest { noteService.addDestination(noteId, request(parkingWon = -100)) }
        assertBadRequest { noteService.addDestination(noteId, request(mode = "WALK")) }
    }

    @Test
    fun `목적지 PATCH 의 검증은 바꾼 뒤의 값으로 한다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest())

        // when / then — 좌표를 한국 밖으로 옮기려 하면 400
        assertBadRequest {
            noteService.patchDestination(
                noteId,
                destinationId,
                HomeDestinationRequest(lat = 35.0, lng = 140.0),
                setOf("lat", "lng"),
            )
        }
        // 경도만 바꿔도 위도는 기존값(정상)과 합쳐 검증한다
        assertBadRequest {
            noteService.patchDestination(noteId, destinationId, HomeDestinationRequest(lng = 140.0), setOf("lng"))
        }
        assertBadRequest {
            noteService.patchDestination(noteId, destinationId, HomeDestinationRequest(mode = "BIKE"), setOf("mode"))
        }
    }

    // ── 후보지 ────────────────────────────────────────────────────────────

    @Test
    fun `후보지를 필수값만 넣어 등록하면 나머지는 기본값이다`() {
        // given
        val noteId = createNote()

        // when
        val candidate = noteService.addCandidate(noteId, candidateRequest("판교 백현동 아파트")).candidate

        // then — 이름·좌표 외에는 기본값이다
        assertThat(candidate.noteId).isEqualTo(noteId)
        assertThat(candidate.name).isEqualTo("판교 백현동 아파트")
        assertThat(candidate.placeName).isEmpty()
        assertThat(candidate.address).isEmpty()
        assertThat(candidate.memo).isEmpty()
        assertThat(candidate.sortOrder).isZero()
    }

    @Test
    fun `후보지 PATCH 는 보낸 필드만 바꾼다`() {
        // given
        val noteId = createNote()
        val candidateId = createCandidate(
            noteId,
            HomeCandidateRequest(
                name = "서초 반포동 빌라",
                placeName = "반포동 일동미라주",
                lat = 37.5042,
                lng = 126.9957,
                memo = "남향",
            ),
        )

        // when — 메모만
        noteService.patchCandidate(
            noteId,
            candidateId,
            HomeCandidateRequest(memo = "남향, 2024년 준공"),
            setOf("memo"),
        )

        // then
        val saved = jdbcClient.sql(
            """
            SELECT name, place_name, lat, lng, memo, sort_order
            FROM home_candidate
            WHERE id = :id
            """,
        )
            .param("id", candidateId)
            .query { rs, _ ->
                listOf<Any?>(
                    rs.getString("name"),
                    rs.getString("place_name"),
                    rs.getDouble("lat"),
                    rs.getDouble("lng"),
                    rs.getString("memo"),
                    rs.getInt("sort_order"),
                )
            }
            .single()
        assertThat(saved).containsExactly("서초 반포동 빌라", "반포동 일동미라주", 37.5042, 126.9957, "남향, 2024년 준공", 0)
    }

    @Test
    fun `후보지 PATCH 에 없을 수 없는 값을 null 로 보내면 거절한다`() {
        // given
        val noteId = createNote()
        val candidateId = createCandidate(noteId, candidateRequest())

        // when / then — 현재 값으로 덮지 않고 거절한다
        assertBadRequest {
            noteService.patchCandidate(noteId, candidateId, HomeCandidateRequest(name = null), setOf("name"))
        }
        assertBadRequest {
            noteService.patchCandidate(noteId, candidateId, HomeCandidateRequest(lat = null), setOf("lat"))
        }
    }

    @Test
    fun `후보지를 지우면 그 구간의 표본도 지워진다`() {
        // given
        val noteId = createNote()
        val destinationId = createDestination(noteId, destinationRequest())
        val candidateId = createCandidate(noteId, candidateRequest())
        fixtures.insertSample(candidateId, destinationId, slot = "0730", date = HomeTestFixtures.TODAY, minutes = 22)

        // when
        noteService.deleteCandidate(noteId, candidateId)

        // then
        assertThat(fixtures.countCandidates()).isZero()
        assertThat(fixtures.countSamples()).isZero()
        assertThat(fixtures.countDestinations()).isEqualTo(1)
    }

    @Test
    fun `다른 노트의 후보지 id 나 없는 id 로는 404 다`() {
        // given
        val noteA = createNote("A")
        val noteB = createNote("B")
        val candidateOfB = createCandidate(noteB, candidateRequest())

        // when / then
        assertStatus(HttpStatus.NOT_FOUND) {
            noteService.patchCandidate(noteA, candidateOfB, candidateRequest("바꿈"), setOf("name"))
        }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.deleteCandidate(noteA, candidateOfB) }
        assertStatus(HttpStatus.NOT_FOUND) {
            noteService.patchCandidate(noteA, 999L, candidateRequest("바꿈"), setOf("name"))
        }
        assertStatus(HttpStatus.NOT_FOUND) { noteService.deleteCandidate(noteA, 999L) }
    }

    @Test
    fun `후보지 등록 검증 — 이름·장소·좌표·메모`() {
        // given
        val noteId = createNote()
        fun candidate(
            name: String? = "후보",
            placeName: String? = "",
            address: String? = "",
            lat: Double? = 37.4012,
            lng: Double? = 127.1082,
            memo: String? = "",
        ) = HomeCandidateRequest(name, placeName, address, lat, lng, memo)

        // when / then
        assertBadRequest { noteService.addCandidate(noteId, candidate(name = " ")) }
        assertBadRequest { noteService.addCandidate(noteId, candidate(name = "가".repeat(101))) }
        assertBadRequest { noteService.addCandidate(noteId, candidate(placeName = "가".repeat(201))) }
        assertBadRequest { noteService.addCandidate(noteId, candidate(address = "가".repeat(201))) }
        assertBadRequest { noteService.addCandidate(noteId, candidate(lat = null)) }
        assertBadRequest { noteService.addCandidate(noteId, candidate(lng = null)) }
        assertBadRequest { noteService.addCandidate(noteId, candidate(lat = 32.9)) }
        assertBadRequest { noteService.addCandidate(noteId, candidate(lng = 133.1)) }
        assertBadRequest { noteService.addCandidate(noteId, candidate(memo = "가".repeat(2001))) }
    }
}
