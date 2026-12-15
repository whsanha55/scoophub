package com.scoophub.home.vo

import tools.jackson.databind.JsonNode

/**
 * 노트 설정의 유효값 — 자차 연비·유류비.
 * 저장되는 settings JSON 에는 사용자가 바꾼 키만 있고, 없는 키는 기본값으로 채운다
 */
data class HomeSettings(
    /** 자차 연비 (km/L) */
    val fuelEfficiency: Double,
    /** 유류비 (원/L) */
    val fuelPrice: Int,
) {
    companion object {
        const val DEFAULT_FUEL_EFFICIENCY = 12.0
        const val DEFAULT_FUEL_PRICE = 1750

        const val KEY_FUEL_EFFICIENCY = "fuel_efficiency"
        const val KEY_FUEL_PRICE = "fuel_price"

        /** 숫자가 아닌 값은 없는 것으로 본다 */
        private fun JsonNode.number(key: String): Double? = get(key)?.takeIf { it.isNumber }?.asDouble()

        fun from(settings: JsonNode): HomeSettings = HomeSettings(
            fuelEfficiency = settings.number(KEY_FUEL_EFFICIENCY) ?: DEFAULT_FUEL_EFFICIENCY,
            fuelPrice = settings.number(KEY_FUEL_PRICE)?.toInt() ?: DEFAULT_FUEL_PRICE,
        )
    }
}
