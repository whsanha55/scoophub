package com.scoophub.system.dto

import com.scoophub.system.service.SubwayGraphCheckService

/** 자가진단 점검 항목 — 통과 여부와 실제 값(기준 포함) */
data class DiagnosisItem(val id: String, val label: String, val passed: Boolean, val detail: String) {
    companion object {
        fun from(item: SubwayGraphCheckService.Item) =
            DiagnosisItem(id = item.id, label = item.label, passed = item.passed, detail = item.detail)
    }
}

/** 자가진단 결과 — 지하철 데이터·그래프 점검. 실패가 있으면 [recovery] 명령으로 복구한다 */
data class DiagnosisReport(val healthy: Boolean, val items: List<DiagnosisItem>, val recovery: List<String>) {
    companion object {
        fun from(items: List<SubwayGraphCheckService.Item>) = DiagnosisReport(
            healthy = items.all { it.passed },
            items = items.map(DiagnosisItem::from),
            recovery = SubwayGraphCheckService.RECOVERY_COMMANDS,
        )
    }
}
