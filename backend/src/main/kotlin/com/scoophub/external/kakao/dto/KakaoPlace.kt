package com.scoophub.external.kakao.dto

/** 키워드 장소 검색 결과 한 건. lng/lat 은 WGS84 이다 (Kakao 는 경도를 x, 위도를 y 로 부른다) */
data class KakaoPlace(
    val placeName: String,
    val addressName: String,
    val roadAddressName: String?,
    val categoryName: String?,
    val categoryGroupName: String?,
    val phone: String?,
    val lng: Double,
    val lat: Double,
)
