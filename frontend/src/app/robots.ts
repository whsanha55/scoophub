import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const SITE_URL = "https://scoophub.gonamu.com";

// 로그인이 필요 없는 공개 페이지(뉴스·주식·날씨·게임·계산기)만 검색 노출.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/system", "/hotdeal", "/login", "/auth", "/api/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
