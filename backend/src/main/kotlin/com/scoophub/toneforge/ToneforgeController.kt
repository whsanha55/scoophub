package com.scoophub.toneforge

import com.scoophub.global.api.ApiResponse
import com.scoophub.global.api.ResponseMeta
import com.scoophub.global.auth.SuperOnly
import com.scoophub.toneforge.dto.ToneforgeAnswerRequest
import com.scoophub.toneforge.dto.ToneforgeRoundResponse
import com.scoophub.toneforge.dto.ToneforgeSituationCreateRequest
import com.scoophub.toneforge.dto.ToneforgeSituationPatchRequest
import com.scoophub.toneforge.dto.ToneforgeSituationResponse
import com.scoophub.toneforge.dto.ToneforgeVersionResponse
import com.scoophub.toneforge.service.ToneforgeService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.Clock

@Tag(name = "Toneforge", description = "상황별 말투를 고르고 버전으로 쌓는 오너 전용 API")
@SuperOnly
@RestController
class ToneforgeController(private val service: ToneforgeService, private val clock: Clock) {

    @Operation(summary = "상황 목록 (지금 버전, 남은 카드, 지금까지 체크한 카드)")
    @GetMapping("/api/toneforge/situations")
    fun getSituations(): ApiResponse<List<ToneforgeSituationResponse>> = listResponse(service.findAllSituations())

    @Operation(summary = "상황 추가 (시작 본문으로 v1 을 함께 만듦)")
    @PostMapping("/api/toneforge/situations")
    fun createSituation(@RequestBody body: ToneforgeSituationCreateRequest): ApiResponse<ToneforgeSituationResponse> =
        ApiResponse.ok(service.createSituation(body), ResponseMeta(clock.instant()))

    @Operation(summary = "상황 이름·설명 수정 (보낸 값만)")
    @PatchMapping("/api/toneforge/situations/{id}")
    fun updateSituation(
        @PathVariable id: Long,
        @RequestBody body: ToneforgeSituationPatchRequest,
    ): ApiResponse<ToneforgeSituationResponse> =
        ApiResponse.ok(service.updateSituation(id, body), ResponseMeta(clock.instant()))

    @Operation(summary = "버전 목록, 최신부터 (본문, 바꾼 이유, 고른 비율과 건수)")
    @GetMapping("/api/toneforge/situations/{id}/versions")
    fun getVersions(@PathVariable id: Long): ApiResponse<List<ToneforgeVersionResponse>> =
        listResponse(service.findVersions(id))

    @Operation(summary = "지금 버전의 카드 (체크한 카드 먼저, 그다음 남은 카드. situation_id 로 거름)")
    @GetMapping("/api/toneforge/rounds")
    fun getRounds(
        @RequestParam("situation_id", required = false) situationId: Long?,
    ): ApiResponse<List<ToneforgeRoundResponse>> = listResponse(service.findCurrentRounds(situationId))

    @Operation(summary = "카드의 답 저장 (고른 후보, 직접 입력, 메모. 다시 저장하면 통째로 바뀜)")
    @PutMapping("/api/toneforge/rounds/{id}/answer")
    fun changeAnswer(
        @PathVariable id: Long,
        @RequestBody body: ToneforgeAnswerRequest,
    ): ApiResponse<ToneforgeRoundResponse> =
        ApiResponse.ok(service.changeAnswer(id, body), ResponseMeta(clock.instant()))

    private fun <T> listResponse(items: List<T>) =
        ApiResponse.ok(items, ResponseMeta(clock.instant(), total = items.size))
}
