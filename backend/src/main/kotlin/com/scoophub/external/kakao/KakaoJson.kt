package com.scoophub.external.kakao

import com.scoophub.global.jackson.scalar
import tools.jackson.databind.JsonNode

/** 문자열 필드 — 없거나 null 이거나 비어 있으면 null. Kakao 는 선택 문자열을 빈 문자열로 보내기도 한다 */
internal fun JsonNode.text(field: String): String? = scalar(field)?.takeIf { it.isNotBlank() }
