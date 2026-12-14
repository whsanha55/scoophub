package com.scoophub.external.kakao

import com.scoophub.global.jackson.scalar
import tools.jackson.databind.JsonNode

/** 문자열 필드 — 없거나 null 이거나 비어 있으면 null. Kakao 는 선택 문자열을 빈 문자열로 보내기도 한다 */
internal fun JsonNode.text(field: String): String? = scalar(field)?.takeIf { it.isNotBlank() }

/** 숫자 필드 — 없거나 null 이거나 숫자가 아니면 null. Kakao 는 선택 숫자를 생략한다 */
internal fun JsonNode?.int(field: String): Int? = this?.get(field)?.takeIf { it.isNumber }?.asInt()

/** 초를 분으로 반올림한다 — 90초는 2분, 89초는 1분 */
internal fun toMinutes(seconds: Int): Int = (seconds + HALF_MINUTE_SECONDS) / SECONDS_PER_MINUTE

private const val SECONDS_PER_MINUTE = 60
private const val HALF_MINUTE_SECONDS = 30
