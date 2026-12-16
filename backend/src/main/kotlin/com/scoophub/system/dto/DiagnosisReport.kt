package com.scoophub.system.dto

import com.scoophub.system.service.SubwayGraphCheckService

/** 자가진단 점검 항목 — 통과 여부와 실제 값(기준 포함). [judged] 가 거짓이면 판단할 데이터가 없다는 뜻이다 */
data class DiagnosisItem(
    val id: String,
    val label: String,
    val passed: Boolean,
    val judged: Boolean,
    val detail: String,
) {
    companion object {
        fun from(item: SubwayGraphCheckService.Item) = DiagnosisItem(
            id = item.id,
            label = item.label,
            passed = item.passed,
            judged = item.judged,
            detail = item.detail,
        )
    }
}

/** 복구 안내 — [summary] 한 문장과 저장소 루트에서 순서대로 실행하는 명령 [steps] */
data class DiagnosisRecovery(val summary: String, val steps: List<String>)

/** 자가진단 결과 — 지하철 데이터·그래프 점검. 실패가 있으면 [recovery] 대로 복구한다 */
data class DiagnosisReport(val healthy: Boolean, val items: List<DiagnosisItem>, val recovery: DiagnosisRecovery) {
    companion object {
        fun from(result: SubwayGraphCheckService.Result) = DiagnosisReport(
            healthy = result.healthy,
            items = result.items.map(DiagnosisItem::from),
            recovery = DiagnosisRecovery(summary = result.recovery.summary, steps = result.recovery.steps),
        )
    }
}
