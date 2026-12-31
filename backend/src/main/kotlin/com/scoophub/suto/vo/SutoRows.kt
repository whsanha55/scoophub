package com.scoophub.suto.vo

import java.time.Instant
import java.time.LocalDate

data class SutoBoardRow(
    val board: String,
    val title: String,
    val isPublic: Boolean,
    val sort: Int,
    val hidden: Boolean,
    val historySkipKeys: List<String>,
    val updatedAt: Instant?,
    /** 마지막 반영 이후 오류 수. 공개 조회에서는 0 */
    val errorCount: Int,
)

/** suto_item(오너) 또는 suto_item_public(공개) 한 행. data·mark 는 JSON 문자열 */
data class SutoItemRow(
    val id: Long,
    val board: String,
    val extKey: String,
    val isManual: Boolean,
    val title: String,
    val url: String?,
    val category: String?,
    val area: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val firstSeenAt: Instant,
    val data: String,
    /** 오너 조회에서만 채운다. 표시 행이 없으면 null */
    val mark: SutoMarkRow?,
    /** 응모 행동 기록(suto_action) 수. 오너 조회에서만 채운다 */
    val actionCount: Int = 0,
)

data class SutoMarkRow(
    val status: String?,
    val memo: String,
    val reqState: String?,
    val reqResult: String?,
    val markedAt: Instant,
    val processedAt: Instant?,
    val data: String,
)

data class SutoSettingRow(
    val key: String,
    val value: String,
    val isPublic: Boolean,
    val keepHistory: Boolean,
    val updatedAt: Instant,
)

/** suto_item_history 한 줄. before·after 는 바뀐 키만 담은 JSON 문자열(표시는 _mark 안) */
data class SutoHistoryRow(val changedAt: Instant, val changedBy: String, val before: String, val after: String)

/** suto_phone_notice 한 줄(서브폰 알림 기록) */
data class SutoPhoneNoticeRow(
    val id: Long,
    val app: String,
    val sender: String,
    val room: String,
    val body: String,
    val receivedAt: Instant,
    val state: String,
    val reason: String,
)

/** 응모 행동 기록을 거르는 조건. 없으면 전부 */
data class SutoActionQuery(
    val itemId: Long? = null,
    val platform: String? = null,
    val action: String? = null,
    val result: String? = null,
    val since: Instant? = null,
    val until: Instant? = null,
    val beforeId: Long? = null,
)

/** suto_action 한 줄(응모 행동 기록)과 장부 항목 제목. detail 은 JSON 글 */
data class SutoActionRow(
    val id: Long,
    val itemId: Long?,
    val itemTitle: String?,
    val actedAt: Instant,
    val platform: String,
    val action: String,
    val result: String,
    val source: String,
    val detail: String,
)

/**
 * 응모한 이벤트 하나. completed = 장부가 응모완료, at = 응모완료 시각(아니면 마지막 행동 시각), day = at 의 한국 날짜.
 * platform = 장부의 플랫폼(이벤트마다 하나). 응모완료인데 행동 기록이 없는 항목도 들어온다.
 */
data class SutoActionEventRow(
    val itemId: Long,
    val itemTitle: String,
    val day: LocalDate,
    val at: Instant,
    val completed: Boolean,
    val platform: String,
    val appliedBy: String?,
)

data class SutoActionPlatformRow(val platform: String, val count: Int)

data class SutoActionTypeRow(val action: String, val title: String, val description: String)

data class SutoActionCountRow(val platform: String, val action: String, val result: String, val count: Int)

data class SutoErrorRow(val id: Long, val source: String, val message: String, val occurredAt: Instant)

/** 여행 기준가(1인): 항공 + 숙소 1박 방값 ÷ 2 × 박수. 설정 travel/base */
data class TravelBase(val flight: Long, val room: Long)

/** 항목 생성. 웹에서 넣은 항목이라 is_manual = TRUE */
data class SutoItemCreate(
    val extKey: String,
    val title: String,
    val url: String?,
    val category: String?,
    val area: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val data: String,
)

/** 항목 수정. null 인 컬럼은 그대로 두고, dataPatch 는 data || patch 로 합친다 */
data class SutoItemPatch(
    val title: String?,
    val url: String?,
    val category: String?,
    val area: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val dataPatch: String?,
)

/** 보드 항목 조회 조건. statuses·q 는 응모 장부만 쓴다 */
data class SutoItemQuery(val view: String? = null, val statuses: List<String> = emptyList(), val q: String? = null)
