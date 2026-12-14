package com.scoophub.external.kakao.dto

/** 주소 검색 결과 한 건. lng/lat 은 WGS84 이다 (Kakao 는 경도를 x, 위도를 y 로 부른다) */
data class KakaoAddress(
    /** 검색어에 맞춰 고른 대표 주소 — 지번 검색이면 지번, 도로명 검색이면 도로명 */
    val addressName: String,
    /** 도로명 주소. 지번·지역 검색 결과에는 없다 */
    val roadAddressName: String?,
    /** REGION | ROAD | REGION_ADDR | ROAD_ADDR */
    val addressType: String?,
    val region1DepthName: String?,
    val region2DepthName: String?,
    val region3DepthName: String?,
    /** 법정동 코드 */
    val bCode: String?,
    val lng: Double,
    val lat: Double,
)
