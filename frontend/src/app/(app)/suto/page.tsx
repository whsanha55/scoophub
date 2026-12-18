import { redirect } from "next/navigation";

export default function SutoPage() {
  redirect("/suto/suto"); // 응모 장부(오너 전용). 비로그인은 그 화면의 로그인 안내와 보드 탭으로
}
