package com.scoophub.home.dto

import com.scoophub.external.kakao.dto.KakaoPlace
import io.swagger.v3.oas.annotations.media.Schema

data class HomePlaceResponse(
    @field:Schema(description = "장소 이름", example = "판교테크노밸리")
    val placeName: String,
    @field:Schema(description = "지번 주소", example = "경기 성남시 분당구 삼평동 681")
    val addressName: String,
    @field:Schema(description = "도로명 주소. 없으면 비어 있다", example = "경기 성남시 분당구 판교역로 146")
    val roadAddressName: String?,
    @field:Schema(description = "카테고리 (상위 > 하위)", example = "기관,단체 > 기업")
    val categoryName: String?,
    @field:Schema(description = "카테고리 그룹", example = "회사")
    val categoryGroupName: String?,
    @field:Schema(description = "전화번호", example = "031-000-0000")
    val phone: String?,
    @field:Schema(description = "위도 (WGS84)", example = "37.4012")
    val lat: Double,
    @field:Schema(description = "경도 (WGS84)", example = "127.1095")
    val lng: Double,
) {
    companion object {
        fun from(place: KakaoPlace) = HomePlaceResponse(
            placeName = place.placeName,
            addressName = place.addressName,
            roadAddressName = place.roadAddressName,
            categoryName = place.categoryName,
            categoryGroupName = place.categoryGroupName,
            phone = place.phone,
            lat = place.lat,
            lng = place.lng,
        )
    }
}
