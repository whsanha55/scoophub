package com.scoophub.external.kakao

/** 카카오 API 호출 실패. statusCode 는 HTTP 오류 응답이 없으면(연결 실패·timeout 등) null */
class KakaoApiException(val statusCode: Int?, message: String) : RuntimeException(message)
