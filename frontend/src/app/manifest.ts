import type { MetadataRoute } from "next";

// 안드로이드 Chrome "앱 설치"용. 앱을 열면 이벤트 보드부터 보인다.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ScoopHub",
    short_name: "ScoopHub",
    start_url: "/suto",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
