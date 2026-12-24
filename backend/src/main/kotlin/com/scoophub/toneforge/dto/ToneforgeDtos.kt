package com.scoophub.toneforge.dto

import com.scoophub.toneforge.vo.ToneforgeCandidateRow
import com.scoophub.toneforge.vo.ToneforgeRoundRow
import com.scoophub.toneforge.vo.ToneforgeSituationRow
import com.scoophub.toneforge.vo.ToneforgeVersionRow
import io.swagger.v3.oas.annotations.media.Schema
import java.time.Instant
import kotlin.math.roundToInt

data class ToneforgeSituationCreateRequest(
    @field:Schema(description = "상황 이름 (겹치면 409)", example = "블로그 후기")
    val name: String,
    @field:Schema(description = "언제, 누구에게 쓰는 글인지", example = "체험단 후기 글")
    val description: String = "",
)

/** 보낸 값만 바꾼다 */
data class ToneforgeSituationPatchRequest(
    @field:Schema(description = "상황 이름 (겹치면 409)", example = "블로그 후기")
    val name: String? = null,
    @field:Schema(description = "언제, 누구에게 쓰는 글인지", example = "체험단 후기 글")
    val description: String? = null,
)

data class ToneforgeAnswerRequest(
    @field:Schema(description = "고른 후보 ID 전부. 빈 배열이고 직접 입력도 없으면 \"전부 별로\"", example = "[11, 13]")
    val candidateIds: List<Long>,
    @field:Schema(description = "6번 직접 입력. 체크하지 않았으면 null", example = "첫날 갑니다.")
    val customText: String? = null,
    @field:Schema(description = "메모", example = "느낌표가 많아서 별로")
    val memo: String = "",
)

data class ToneforgeSituationResponse(
    @field:Schema(description = "상황 ID", example = "1")
    val id: Long,
    @field:Schema(description = "상황 이름", example = "이벤트 댓글")
    val name: String,
    @field:Schema(description = "언제, 누구에게 쓰는 글인지", example = "인스타 이벤트에 다는 댓글")
    val description: String,
    @field:Schema(description = "지금 버전 번호", example = "3")
    val versionNo: Int,
    @field:Schema(description = "지금 버전에서 체크하지 않은 카드 수", example = "12")
    val remainingCount: Int,
    @field:Schema(description = "모든 버전에서 지금까지 체크한 카드 수", example = "58")
    val answeredCount: Int,
) {
    companion object {
        fun from(row: ToneforgeSituationRow) = ToneforgeSituationResponse(
            id = row.id,
            name = row.name,
            description = row.description,
            versionNo = row.versionNo,
            remainingCount = row.remainingCount,
            answeredCount = row.answeredCount,
        )
    }
}

data class ToneforgeVersionResponse(
    @field:Schema(description = "버전 ID", example = "3")
    val id: Long,
    @field:Schema(description = "버전 번호", example = "3")
    val versionNo: Int,
    @field:Schema(description = "말투 규칙과 예시 (md)", example = "존댓말, 1~2문장")
    val body: String,
    @field:Schema(description = "무엇을 왜 바꿨나", example = "이모지를 뺐다")
    val changeNote: String,
    @field:Schema(description = "만든 시각", example = "2026-12-24T00:00:00Z")
    val createdAt: Instant,
    @field:Schema(description = "체크한 카드 수", example = "6")
    val answeredCount: Int,
    @field:Schema(description = "고른 후보 수 (직접 입력은 넣지 않음)", example = "14")
    val pickedCount: Int,
    @field:Schema(description = "체크한 카드의 후보 수 (카드 × 5)", example = "30")
    val candidateCount: Int,
    @field:Schema(description = "고른 비율(%). 체크한 카드가 없으면 0", example = "47")
    val pickedPercent: Int,
    @field:Schema(description = "직접 입력한 카드 수", example = "1")
    val customCount: Int,
    @field:Schema(description = "전부 별로인 카드 수", example = "0")
    val rejectedCount: Int,
) {
    companion object {
        private const val CANDIDATES_PER_ROUND = 5

        fun from(row: ToneforgeVersionRow): ToneforgeVersionResponse {
            val candidateCount = row.answeredCount * CANDIDATES_PER_ROUND
            return ToneforgeVersionResponse(
                id = row.id,
                versionNo = row.versionNo,
                body = row.body,
                changeNote = row.changeNote,
                createdAt = row.createdAt,
                answeredCount = row.answeredCount,
                pickedCount = row.pickedCount,
                candidateCount = candidateCount,
                pickedPercent = if (candidateCount == 0) 0 else (row.pickedCount * 100.0 / candidateCount).roundToInt(),
                customCount = row.customCount,
                rejectedCount = row.rejectedCount,
            )
        }
    }
}

data class ToneforgeRoundResponse(
    @field:Schema(description = "카드 ID", example = "7")
    val id: Long,
    @field:Schema(description = "상황 ID", example = "1")
    val situationId: Long,
    @field:Schema(description = "상황 이름", example = "이벤트 댓글")
    val situationName: String,
    @field:Schema(description = "카드를 만든 버전 번호", example = "3")
    val versionNo: Int,
    @field:Schema(description = "글감", example = "가장 기대되는 점을 댓글로 남겨 주세요.")
    val prompt: String,
    @field:Schema(description = "후보 (번호순)")
    val candidates: List<ToneforgeCandidateResponse>,
    @field:Schema(description = "6번 직접 입력. 고르지 않았으면 null", example = "첫날 갑니다.")
    val customText: String?,
    @field:Schema(description = "메모", example = "느낌표가 많아서 별로")
    val memo: String,
    @field:Schema(description = "체크한 시각. 아직이면 null", example = "2026-12-24T00:00:00Z")
    val answeredAt: Instant?,
) {
    companion object {
        fun from(row: ToneforgeRoundRow, candidates: List<ToneforgeCandidateRow>) = ToneforgeRoundResponse(
            id = row.id,
            situationId = row.situationId,
            situationName = row.situationName,
            versionNo = row.versionNo,
            prompt = row.prompt,
            candidates = candidates.map { ToneforgeCandidateResponse.from(it) },
            customText = row.customText,
            memo = row.memo,
            answeredAt = row.answeredAt,
        )
    }
}

data class ToneforgeCandidateResponse(
    @field:Schema(description = "후보 ID", example = "11")
    val id: Long,
    @field:Schema(description = "번호 (1~5)", example = "1")
    val position: Int,
    @field:Schema(description = "문장", example = "딸기 라떼는 못 참죠.")
    val text: String,
    @field:Schema(description = "골랐는지", example = "true")
    val isPicked: Boolean,
) {
    companion object {
        fun from(row: ToneforgeCandidateRow) = ToneforgeCandidateResponse(row.id, row.position, row.text, row.isPicked)
    }
}
