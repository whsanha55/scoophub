package com.scoophub.toneforge.vo

import java.time.Instant

data class ToneforgeSituationRow(
    val id: Long,
    val name: String,
    val description: String,
    /** 지금 버전(가장 큰 번호) */
    val versionNo: Int,
    /** 지금 버전에서 아직 체크하지 않은 카드 */
    val remainingCount: Int,
    /** 지난 버전까지 모두 더한, 체크한 카드 */
    val answeredCount: Int,
)

data class ToneforgeVersionRow(
    val id: Long,
    val versionNo: Int,
    val body: String,
    val changeNote: String,
    val createdAt: Instant,
    val answeredCount: Int,
    val pickedCount: Int,
    val customCount: Int,
    /** 후보도 직접 입력도 고르지 않은 카드(전부 별로) */
    val rejectedCount: Int,
)

data class ToneforgeRoundRow(
    val id: Long,
    val situationId: Long,
    val situationName: String,
    val versionNo: Int,
    val prompt: String,
    val customText: String?,
    val memo: String,
    val answeredAt: Instant?,
)

data class ToneforgeCandidateRow(
    val id: Long,
    val roundId: Long,
    val position: Int,
    val text: String,
    val isPicked: Boolean,
)
