package com.scoophub.home

import com.scoophub.external.kakao.KakaoApiException
import com.scoophub.external.kakao.KakaoLocalClient
import com.scoophub.global.api.ApiResponse
import com.scoophub.global.api.ResponseMeta
import com.scoophub.global.auth.SuperOnly
import com.scoophub.home.dto.HomeCandidateRequest
import com.scoophub.home.dto.HomeCandidateResponse
import com.scoophub.home.dto.HomeDestinationRequest
import com.scoophub.home.dto.HomeDestinationResponse
import com.scoophub.home.dto.HomeLegStatResponse
import com.scoophub.home.dto.HomeMeasureNowResponse
import com.scoophub.home.dto.HomeNoteDetailResponse
import com.scoophub.home.dto.HomeNoteRequest
import com.scoophub.home.dto.HomeNoteResponse
import com.scoophub.home.dto.HomePlaceResponse
import com.scoophub.home.facade.HomeNoteFacade
import com.scoophub.home.service.HomeLegMeasureService
import com.scoophub.home.service.HomeNoteService
import io.github.oshai.kotlinlogging.KotlinLogging
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.media.Content
import io.swagger.v3.oas.annotations.media.Schema
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import tools.jackson.core.JacksonException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Clock
import io.swagger.v3.oas.annotations.parameters.RequestBody as SwaggerRequestBody

private val log = KotlinLogging.logger {}

/**
 * 사는곳 비교 API — 사용자는 super 한 명이라 노트마다 소유자를 두지 않고 [SuperOnly] 로 막는다.
 * 노트를 열 때는 저장된 통상 시간만 읽고(외부 호출 없음), 측정은 "지금 측정"과 출근 슬롯 잡이 한다
 */
@RestController
@RequestMapping("/api/home")
class HomeController(
    private val localClient: KakaoLocalClient,
    private val noteService: HomeNoteService,
    private val noteFacade: HomeNoteFacade,
    private val measureService: HomeLegMeasureService,
    private val jsonMapper: JsonMapper,
    private val clock: Clock,
) {
    @Tag(name = "Home")
    @Operation(summary = "장소 검색 후보 (이름·주소·좌표) — 고른 결과를 목적지·후보지에 그대로 저장한다")
    @SuperOnly
    @GetMapping("/places")
    fun searchPlaces(@RequestParam query: String): ApiResponse<List<HomePlaceResponse>> {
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
        val responses = places.map { HomePlaceResponse.from(it) }
        return ApiResponse.ok(responses, ResponseMeta(clock.instant(), total = responses.size))
    }

    // ── 노트 ──────────────────────────────────────────────────────────────

    @Tag(name = "Home")
    @Operation(summary = "비교 노트 목록 (최신 순, 목적지·후보지 수 포함)")
    @SuperOnly
    @GetMapping("/notes")
    fun getNotes(): ApiResponse<List<HomeNoteResponse>> {
        val notes = noteService.findAll().map { HomeNoteResponse.from(it) }
        return ApiResponse.ok(notes, ResponseMeta(clock.instant(), total = notes.size))
    }

    @Tag(name = "Home")
    @Operation(summary = "비교 노트 생성 (가중치·예산·설정은 생략하면 기본값)")
    @SuperOnly
    @PostMapping("/notes")
    fun createNote(@RequestBody body: HomeNoteRequest): ApiResponse<HomeNoteResponse> =
        ApiResponse.ok(HomeNoteResponse.ofNew(noteService.create(body)), ResponseMeta(clock.instant()))

    @Tag(name = "Home")
    @Operation(summary = "비교 노트 상세 — 노트·목적지·후보지·구간별 통계. 열 때 last_opened_at 을 갱신한다")
    @SuperOnly
    @GetMapping("/notes/{id}")
    fun getNote(@PathVariable("id") noteId: Long): ApiResponse<HomeNoteDetailResponse> =
        ApiResponse.ok(HomeNoteDetailResponse.from(noteService.getDetail(noteId)), ResponseMeta(clock.instant()))

    @Tag(name = "Home")
    @Operation(summary = "비교 노트 변경 (보내지 않은 키는 바꾸지 않고, null 을 보내면 지운다 — 설정은 보낸 키만)")
    @SuperOnly
    @PatchMapping("/notes/{id}")
    fun patchNote(
        @PathVariable("id") noteId: Long,
        @SwaggerRequestBody(
            content = [
                Content(
                    mediaType = "application/json",
                    schema = Schema(implementation = HomeNoteRequest::class),
                ),
            ],
        )
        @RequestBody body: JsonNode,
    ): ApiResponse<HomeNoteResponse> {
        noteService.patch(noteId, read(body), body.presentKeys())
        return ApiResponse.ok(HomeNoteResponse.from(noteService.findSummary(noteId)), meta())
    }

    @Tag(name = "Home")
    @Operation(summary = "비교 노트 삭제 (목적지·후보지·표본도 함께)")
    @SuperOnly
    @DeleteMapping("/notes/{id}")
    fun deleteNote(@PathVariable("id") noteId: Long): ApiResponse<Map<String, Long>> {
        noteService.delete(noteId)
        return ApiResponse.ok(mapOf("deleted" to noteId), meta())
    }

    // ── 목적지 ────────────────────────────────────────────────────────────

    @Tag(name = "Home")
    @Operation(summary = "목적지 추가 (응답은 바로 돌아가고, 뒤에서 모든 후보지 × 이 목적지의 구간을 다시 잰다)")
    @SuperOnly
    @PostMapping("/notes/{id}/destinations")
    fun addDestination(
        @PathVariable("id") noteId: Long,
        @RequestBody body: HomeDestinationRequest,
    ): ApiResponse<HomeDestinationResponse> =
        ApiResponse.ok(HomeDestinationResponse.from(noteFacade.addDestination(noteId, body)), meta())

    @Tag(name = "Home")
    @Operation(summary = "목적지 변경 (보내지 않은 키는 바꾸지 않고, null 을 보내면 지운다). 좌표·수단이 바뀌면 그 구간의 표본을 지우고 뒤에서 다시 잰다")
    @SuperOnly
    @PatchMapping("/notes/{id}/destinations/{did}")
    fun patchDestination(
        @PathVariable("id") noteId: Long,
        @PathVariable("did") destinationId: Long,
        @SwaggerRequestBody(
            content = [
                Content(
                    mediaType = "application/json",
                    schema = Schema(implementation = HomeDestinationRequest::class),
                ),
            ],
        )
        @RequestBody body: JsonNode,
    ): ApiResponse<HomeDestinationResponse> = ApiResponse.ok(
        HomeDestinationResponse.from(
            noteFacade.patchDestination(noteId, destinationId, read(body), body.presentKeys()),
        ),
        meta(),
    )

    @Tag(name = "Home")
    @Operation(summary = "목적지 삭제 (그 구간의 표본도 함께)")
    @SuperOnly
    @DeleteMapping("/notes/{id}/destinations/{did}")
    fun deleteDestination(
        @PathVariable("id") noteId: Long,
        @PathVariable("did") destinationId: Long,
    ): ApiResponse<Map<String, Long>> {
        noteService.deleteDestination(noteId, destinationId)
        return ApiResponse.ok(mapOf("deleted" to destinationId), meta())
    }

    // ── 후보지 ────────────────────────────────────────────────────────────

    @Tag(name = "Home")
    @Operation(summary = "후보지 추가 (응답은 바로 돌아가고, 뒤에서 이 후보지 × 노트의 켜진 목적지 구간을 다시 잰다)")
    @SuperOnly
    @PostMapping("/notes/{id}/candidates")
    fun addCandidate(
        @PathVariable("id") noteId: Long,
        @RequestBody body: HomeCandidateRequest,
    ): ApiResponse<HomeCandidateResponse> =
        ApiResponse.ok(HomeCandidateResponse.from(noteFacade.addCandidate(noteId, body)), meta())

    @Tag(name = "Home")
    @Operation(summary = "후보지 변경 (보내지 않은 키는 바꾸지 않고, null 을 보내면 지운다). 좌표가 바뀌면 그 후보지 구간의 표본을 지우고 뒤에서 다시 잰다")
    @SuperOnly
    @PatchMapping("/notes/{id}/candidates/{cid}")
    fun patchCandidate(
        @PathVariable("id") noteId: Long,
        @PathVariable("cid") candidateId: Long,
        @SwaggerRequestBody(
            content = [
                Content(
                    mediaType = "application/json",
                    schema = Schema(implementation = HomeCandidateRequest::class),
                ),
            ],
        )
        @RequestBody body: JsonNode,
    ): ApiResponse<HomeCandidateResponse> = ApiResponse.ok(
        HomeCandidateResponse.from(noteFacade.patchCandidate(noteId, candidateId, read(body), body.presentKeys())),
        meta(),
    )

    @Tag(name = "Home")
    @Operation(summary = "후보지 삭제 (그 후보지 구간의 표본도 함께)")
    @SuperOnly
    @DeleteMapping("/notes/{id}/candidates/{cid}")
    fun deleteCandidate(
        @PathVariable("id") noteId: Long,
        @PathVariable("cid") candidateId: Long,
    ): ApiResponse<Map<String, Long>> {
        noteService.deleteCandidate(noteId, candidateId)
        return ApiResponse.ok(mapOf("deleted" to candidateId), meta())
    }

    // ── 통계·측정 ─────────────────────────────────────────────────────────

    @Tag(name = "Home")
    @Operation(summary = "구간별 통계 — 대중교통은 통상 시간·오차·표본 수·신뢰도·도착 시각 초과·요금, 자차는 최신 예측")
    @SuperOnly
    @GetMapping("/notes/{id}/stats")
    fun getStats(@PathVariable("id") noteId: Long): ApiResponse<List<HomeLegStatResponse>> {
        val stats = noteService.findStats(noteId).map { HomeLegStatResponse.from(it) }
        return ApiResponse.ok(stats, ResponseMeta(clock.instant(), total = stats.size))
    }

    @Tag(name = "Home")
    @Operation(summary = "지금 측정 — 대중교통 구간은 지금 시각으로 1회(참고값), 자차 구간은 예측을 다시 받는다")
    @SuperOnly
    @PostMapping("/notes/{id}/measure-now")
    fun measureNow(@PathVariable("id") noteId: Long): ApiResponse<HomeMeasureNowResponse> =
        ApiResponse.ok(HomeMeasureNowResponse.from(measureService.measureNow(noteId)), meta())

    private fun meta(): ResponseMeta = ResponseMeta(clock.instant())

    /**
     * PATCH 본문을 요청 DTO 로 바꾼다. 본문은 [JsonNode] 로 먼저 받는다 — "키가 없음" 과 "null" 을 구분해야 하기 때문이다
     * (DTO 의 nullable 필드는 둘 다 null 이 된다). 값이 타입에 맞지 않으면 400 — Spring 이 본문을 읽지 못할 때와 같다
     */
    private inline fun <reified T> read(body: JsonNode): T = try {
        jsonMapper.treeToValue(body, T::class.java)
    } catch (e: JacksonException) {
        throw ResponseStatusException(HttpStatus.BAD_REQUEST, UNREADABLE_BODY_MESSAGE)
    }

    /** 본문에 있는 키(snake_case) — 객체 값 안의 키는 "<키>.<안의 키>" 로 넣는다. 서비스는 이 키들만 바꾼다 */
    private fun JsonNode.presentKeys(): Set<String> = buildSet {
        propertyNames().forEach { key ->
            add(key)
            get(key)?.takeIf { it.isObject }?.propertyNames()?.forEach { add("$key.$it") }
        }
    }

    companion object {
        private const val MIN_QUERY_LENGTH = 2
        private const val SHORT_QUERY_MESSAGE = "검색어는 2자 이상 입력해주세요"
        private const val PLACE_SEARCH_FAILED_MESSAGE = "장소 검색에 실패했습니다"
        private const val UNREADABLE_BODY_MESSAGE = "요청 본문을 읽을 수 없습니다"
    }
}
