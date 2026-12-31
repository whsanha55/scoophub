package com.scoophub.suto.dto

import com.scoophub.suto.vo.SutoActionCountRow
import com.scoophub.suto.vo.SutoActionEventRow
import com.scoophub.suto.vo.SutoActionPlatformRow
import com.scoophub.suto.vo.SutoActionRow
import com.scoophub.suto.vo.SutoActionTypeRow
import com.scoophub.suto.vo.SutoBoardRow
import com.scoophub.suto.vo.SutoErrorRow
import com.scoophub.suto.vo.SutoHistoryRow
import com.scoophub.suto.vo.SutoItemRow
import com.scoophub.suto.vo.SutoMarkRow
import com.scoophub.suto.vo.SutoPhoneNoticeRow
import com.scoophub.suto.vo.SutoSettingRow
import io.swagger.v3.oas.annotations.media.Schema
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Instant
import java.time.LocalDate

/** 공개 보드 목록(바로가기). 공개·켜진 보드만 */
data class SutoBoardResponse(val board: String, val title: String, val updatedAt: Instant?) {
    companion object {
        fun from(row: SutoBoardRow) = SutoBoardResponse(row.board, row.title, row.updatedAt)
    }
}

/** 오너 보드 목록. 숨김·비공개 보드와 마지막 반영 이후 오류 수까지 */
data class SutoOwnerBoardResponse(
    val board: String,
    val title: String,
    val isPublic: Boolean,
    val sort: Int,
    val hidden: Boolean,
    val historySkipKeys: List<String>,
    val updatedAt: Instant?,
    val errorCount: Int,
) {
    companion object {
        fun from(row: SutoBoardRow) = SutoOwnerBoardResponse(
            board = row.board,
            title = row.title,
            isPublic = row.isPublic,
            sort = row.sort,
            hidden = row.hidden,
            historySkipKeys = row.historySkipKeys,
            updatedAt = row.updatedAt,
            errorCount = row.errorCount,
        )
    }
}

/** 보드 한 개 화면: 보드 정보, 설정(공개 조회면 공개 설정만), 고른 보기의 항목 */
data class SutoBoardItemsResponse(
    val board: String,
    val title: String,
    val updatedAt: Instant?,
    val settings: Map<String, JsonNode>,
    @field:Schema(description = "적용한 보기. 장부를 status·q 로 조회하면 null", example = "todo")
    val view: String?,
    val items: List<SutoItemResponse>,
)

/** 보드 요약: 보기 칩(첫째가 기본)과 건수, 요약 숫자. 건수는 보드 전체 기준 */
data class SutoBoardSummaryResponse(
    val views: List<SutoViewResponse>,
    @field:Schema(description = "응모 장부 상태 칩(여러 개 골라 status= 로 조회). 다른 보드는 빈 목록")
    val statuses: List<SutoViewResponse>,
    val stats: List<SutoStatResponse>,
)

data class SutoViewResponse(
    @field:Schema(description = "items 의 view 값", example = "todo")
    val key: String,
    val label: String,
    val count: Int,
    @field:Schema(description = "지난 것·패스를 뺀 건수(데이트만 다르다). 패스 보기는 count 와 같다")
    val liveCount: Int = count,
)

data class SutoStatResponse(
    val label: String,
    @field:Schema(description = "화면에 그대로 보이는 값", example = "1,234")
    val value: String,
)

data class SutoItemResponse(
    val id: Long,
    val extKey: String,
    @field:Schema(description = "웹·손으로 넣은 항목. 공개 조회에서는 항상 false")
    val isManual: Boolean,
    val title: String,
    val url: String?,
    val category: String?,
    val area: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val firstSeenAt: Instant,
    @field:Schema(description = "보드별 필드. 수집한 JSON 그대로")
    val data: JsonNode,
    @field:Schema(description = "오너 표시. 공개 조회에서는 항상 null")
    val mark: SutoMarkResponse?,
    @field:Schema(description = "응모 행동 기록 수. 공개 조회에서는 항상 0")
    val actionCount: Int = 0,
) {
    companion object {
        fun from(row: SutoItemRow, json: JsonMapper) = SutoItemResponse(
            id = row.id,
            extKey = row.extKey,
            isManual = row.isManual,
            title = row.title,
            url = row.url,
            category = row.category,
            area = row.area,
            startDate = row.startDate,
            endDate = row.endDate,
            firstSeenAt = row.firstSeenAt,
            data = json.readTree(row.data),
            mark = row.mark?.let { SutoMarkResponse.from(it, json) },
            actionCount = row.actionCount,
        )
    }
}

data class SutoMarkResponse(
    val status: String?,
    val memo: String,
    val reqState: String?,
    val reqResult: String?,
    val markedAt: Instant,
    val processedAt: Instant?,
    val data: JsonNode,
) {
    companion object {
        fun from(row: SutoMarkRow, json: JsonMapper) = SutoMarkResponse(
            status = row.status,
            memo = row.memo,
            reqState = row.reqState,
            reqResult = row.reqResult,
            markedAt = row.markedAt,
            processedAt = row.processedAt,
            data = json.readTree(row.data),
        )
    }
}

data class SutoSettingResponse(
    val key: String,
    val value: JsonNode,
    val isPublic: Boolean,
    val keepHistory: Boolean,
    val updatedAt: Instant,
) {
    companion object {
        fun from(row: SutoSettingRow, json: JsonMapper) = SutoSettingResponse(
            key = row.key,
            value = json.readTree(row.value),
            isPublic = row.isPublic,
            keepHistory = row.keepHistory,
            updatedAt = row.updatedAt,
        )
    }
}

/** 항목 변경 한 줄. by = auto(맥미니 자동화, suto_writer) | owner(웹·그 밖) */
data class SutoHistoryResponse(
    val changedAt: Instant,
    @field:Schema(description = "auto = 자동화(suto_writer), owner = 웹·그 밖", example = "auto")
    val by: String,
    @field:Schema(description = "바뀐 키의 이전 값. 공통 컬럼은 _title 처럼 _ 접두, 오너 표시는 _mark 안")
    val before: JsonNode,
    @field:Schema(description = "바뀐 키의 새 값(없어진 키는 null)")
    val after: JsonNode,
) {
    companion object {
        private const val WRITER_ROLE = "suto_writer"

        fun from(row: SutoHistoryRow, json: JsonMapper) = SutoHistoryResponse(
            changedAt = row.changedAt,
            by = if (row.changedBy == WRITER_ROLE) "auto" else "owner",
            before = json.readTree(row.before),
            after = json.readTree(row.after),
        )
    }
}

data class SutoErrorResponse(val id: Long, val source: String, val message: String, val occurredAt: Instant) {
    companion object {
        fun from(row: SutoErrorRow) = SutoErrorResponse(row.id, row.source, row.message, row.occurredAt)
    }
}

data class SutoPhoneNoticeResponse(
    val id: Long,
    @field:Schema(description = "문자 | MMS | 카톡 | 인스타, 그 밖은 패키지 이름", example = "문자")
    val app: String,
    @field:Schema(description = "보낸 사람·번호. 앱 알림은 제목")
    val sender: String,
    @field:Schema(description = "카톡 단체방 이름(없으면 빈 글)")
    val room: String,
    val body: String,
    val receivedAt: Instant,
    @field:Schema(description = "대기(아직 안 정함) | 보냄(디스코드) | 안 보냄", example = "보냄")
    val state: String,
    @field:Schema(description = "보냄·안 보냄으로 정한 이유")
    val reason: String,
) {
    companion object {
        fun from(row: SutoPhoneNoticeRow) = SutoPhoneNoticeResponse(
            id = row.id,
            app = row.app,
            sender = row.sender,
            room = row.room,
            body = row.body,
            receivedAt = row.receivedAt,
            state = row.state,
            reason = row.reason,
        )
    }
}

data class SutoActionResponse(
    val id: Long,
    @field:Schema(description = "응모 장부 항목 번호. 장부에 없는 링크면 null")
    val itemId: Long?,
    val itemTitle: String?,
    val actedAt: Instant,
    @field:Schema(description = "행동한 곳", example = "instagram")
    val platform: String,
    @field:Schema(description = "행동 타입(summary 의 types)", example = "follow")
    val action: String,
    @field:Schema(description = "ok(됨) | already(이미 되어 있음) | fail(안 됨) | unsure(확인 안 됨)", example = "ok")
    val result: String,
    @field:Schema(description = "script(스크립트) | agent(봇이 직접 조작) | owner(오너)", example = "script")
    val source: String,
    @field:Schema(description = "타입마다 다른 상세")
    val detail: JsonNode,
) {
    companion object {
        fun from(row: SutoActionRow, json: JsonMapper) = SutoActionResponse(
            id = row.id,
            itemId = row.itemId,
            itemTitle = row.itemTitle,
            actedAt = row.actedAt,
            platform = row.platform,
            action = row.action,
            result = row.result,
            source = row.source,
            detail = json.readTree(row.detail),
        )
    }
}

/** 응모한 이벤트 하나와 거기서 한 행동(한 순서대로) */
data class SutoActionEventResponse(
    val itemId: Long,
    val itemTitle: String,
    @field:Schema(description = "at 의 한국 날짜")
    val day: LocalDate,
    @field:Schema(description = "응모완료 시각. 완료되지 않았으면 마지막 행동 시각")
    val at: Instant,
    @field:Schema(description = "장부가 응모완료인지")
    val completed: Boolean,
    @field:Schema(description = "장부의 플랫폼", example = "인스타그램")
    val platform: String,
    @field:Schema(description = "장부의 처리 주체", example = "오너")
    val appliedBy: String?,
    @field:Schema(description = "비어 있으면 응모완료인데 기록이 없는 건")
    val actions: List<SutoActionResponse>,
) {
    companion object {
        fun from(row: SutoActionEventRow, actions: List<SutoActionResponse>) = SutoActionEventResponse(
            itemId = row.itemId,
            itemTitle = row.itemTitle,
            day = row.day,
            at = row.at,
            completed = row.completed,
            platform = row.platform,
            appliedBy = row.appliedBy,
            actions = actions,
        )
    }
}

data class SutoActionPlatformResponse(val platform: String, val count: Int)

/** 이벤트별 행동 기록 한 쪽. 건수는 응모완료만 세고 platform·before 로 거르지 않은 값 */
data class SutoActionEventsResponse(
    val total: Int,
    @field:Schema(description = "장부의 플랫폼별 응모 건수, 많은 것부터. 합이 total 이다")
    val platforms: List<SutoActionPlatformResponse>,
    val events: List<SutoActionEventResponse>,
) {
    companion object {
        fun of(platforms: List<SutoActionPlatformRow>, events: List<SutoActionEventResponse>) =
            SutoActionEventsResponse(
                total = platforms.sumOf { it.count },
                platforms = platforms.map { SutoActionPlatformResponse(it.platform, it.count) },
                events = events,
            )
    }
}

data class SutoActionTypeResponse(val action: String, val title: String, val description: String)

data class SutoActionCountResponse(val platform: String, val action: String, val result: String, val count: Int)

/** 행동 기록 화면의 필터 선택지와 기간의 행동 건수 */
data class SutoActionSummaryResponse(
    val types: List<SutoActionTypeResponse>,
    @field:Schema(description = "기록이 있는 플랫폼")
    val platforms: List<String>,
    @field:Schema(description = "기간의 플랫폼·타입·결과별 건수")
    val counts: List<SutoActionCountResponse>,
) {
    companion object {
        fun from(types: List<SutoActionTypeRow>, platforms: List<String>, counts: List<SutoActionCountRow>) =
            SutoActionSummaryResponse(
                types = types.map { SutoActionTypeResponse(it.action, it.title, it.description) },
                platforms = platforms,
                counts = counts.map { SutoActionCountResponse(it.platform, it.action, it.result, it.count) },
            )
    }
}

data class SutoItemCreateRequest(
    @field:Schema(description = "보드 안 고유 키", example = "mn-20261218-1")
    val extKey: String,
    val title: String = "",
    val url: String? = null,
    val category: String? = null,
    val area: String? = null,
    val startDate: LocalDate? = null,
    val endDate: LocalDate? = null,
    @field:Schema(description = "보드별 필드(JSON 객체)")
    val data: JsonNode? = null,
)

/** null 인 필드는 바꾸지 않는다. data 는 기존 data 에 합친다(data || patch) */
data class SutoItemPatchRequest(
    val title: String? = null,
    val url: String? = null,
    val category: String? = null,
    val area: String? = null,
    val startDate: LocalDate? = null,
    val endDate: LocalDate? = null,
    @field:Schema(description = "data 에 합칠 키(JSON 객체)")
    val data: JsonNode? = null,
)

/** status 는 보낸 값으로 바꾼다(null = 표시 해제). memo 는 null 이면 그대로, data 는 합친다 */
data class SutoMarkRequest(
    @field:Schema(description = "보드별 상태값. 응모 장부 did | skip | bot 은 처리 요청이 된다", example = "관심")
    val status: String? = null,
    val memo: String? = null,
    val data: JsonNode? = null,
)

/** 응모 장부 오너 판정. why·due 는 선택(근거·회신 기한) */
data class SutoVerdictRequest(
    @field:Schema(description = "당첨 | 낙첨 | 미정(봇 판정으로 되돌림)", example = "당첨")
    val win: String,
    val why: String? = null,
    @field:Schema(description = "회신 기한(자유 글)", example = "12/20 18시까지")
    val due: String? = null,
)

data class SutoSettingRequest(
    @field:Schema(description = "설정 값(JSON). 통째로 바뀐다")
    val value: JsonNode,
    val isPublic: Boolean? = null,
    val keepHistory: Boolean? = null,
)
