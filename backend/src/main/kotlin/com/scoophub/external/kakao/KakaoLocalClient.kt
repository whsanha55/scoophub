package com.scoophub.external.kakao

import com.scoophub.external.kakao.dto.KakaoAddress
import com.scoophub.external.kakao.dto.KakaoPlace
import com.scoophub.global.config.ScoophubProperties
import com.scoophub.global.jackson.elements
import com.scoophub.global.jackson.scalar
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import tools.jackson.databind.JsonNode

/** 카카오 로컬 API — 키워드 장소 검색과 주소 검색. 좌표는 WGS84 이고 Kakao 는 경도를 x, 위도를 y 로 부른다 */
@Component
class KakaoLocalClient(restClient: RestClient, props: ScoophubProperties) {
    private val restClient = restClient.forKakao(props.kakao.dapiUrl, props.kakao.restApiKey)

    /** 키워드로 장소를 최대 10건 찾는다. 이름이나 좌표가 없는 문서는 뺀다 */
    fun searchPlaces(query: String): List<KakaoPlace> = search(PLACE_SEARCH_PATH, query).mapNotNull(::toPlace)

    /** 주소(지번·도로명·지역명)를 최대 10건 찾는다. 좌표가 없는 문서는 뺀다 */
    fun searchAddresses(query: String): List<KakaoAddress> = search(ADDRESS_SEARCH_PATH, query).mapNotNull(::toAddress)

    /** 두 검색 API 모두 query 와 size 를 받아 documents 배열을 돌려준다. 검색어는 변수로 넘겨 한 번만 인코딩한다 */
    private fun search(path: String, query: String): List<JsonNode> = restClient.getKakaoJson { builder ->
        builder.path(path)
            .queryParam("query", "{query}")
            .queryParam("size", SEARCH_SIZE)
            .build(mapOf("query" to query))
    }["documents"].elements()

    private fun toPlace(document: JsonNode): KakaoPlace? {
        val placeName = document.scalar("place_name") ?: return null
        val lng = document.scalar("x")?.toDoubleOrNull() ?: return null
        val lat = document.scalar("y")?.toDoubleOrNull() ?: return null
        return KakaoPlace(
            placeName = placeName,
            addressName = document.scalar("address_name") ?: "",
            roadAddressName = document.text("road_address_name"),
            categoryName = document.text("category_name"),
            categoryGroupName = document.text("category_group_name"),
            phone = document.text("phone"),
            lng = lng,
            lat = lat,
        )
    }

    private fun toAddress(document: JsonNode): KakaoAddress? {
        val lng = document.scalar("x")?.toDoubleOrNull() ?: return null
        val lat = document.scalar("y")?.toDoubleOrNull() ?: return null
        // 지번 정보는 address, 도로명 정보는 road_address 에 따로 있다 (없으면 null)
        val address = document["address"]
        return KakaoAddress(
            addressName = document.scalar("address_name") ?: "",
            roadAddressName = document["road_address"].text("address_name"),
            addressType = document.text("address_type"),
            region1DepthName = address.text("region_1depth_name"),
            region2DepthName = address.text("region_2depth_name"),
            region3DepthName = address.text("region_3depth_name"),
            bCode = address.text("b_code"),
            lng = lng,
            lat = lat,
        )
    }

    companion object {
        private const val PLACE_SEARCH_PATH = "/v2/local/search/keyword.json"
        private const val ADDRESS_SEARCH_PATH = "/v2/local/search/address.json"
        private const val SEARCH_SIZE = 10
    }
}
