package com.scoophub.external.kakao

/** 카카오 API 호출 실패. statusCode 는 HTTP 오류 응답이 없으면(연결 실패·timeout 등) null */
class KakaoApiException(val statusCode: Int?, message: String) : RuntimeException(message)

/**
 * 두 지점 사이에 경로를 찾지 못했다 — 응답은 정상인데 routes 가 비어 있다.
 * 호출 실패([KakaoApiException]) 가 아니라 측정 결과라 [KakaoApiException] 을 상속하지 않고 따로 둔다
 */
class KakaoRouteNotFoundException(message: String) : RuntimeException(message)
