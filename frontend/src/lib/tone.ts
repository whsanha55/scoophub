// 태그 색 6가지(globals.css --tone-*). 화면이 달라도 같은 뜻이면 같은 색:
// 보라 관심 · 파랑 진행 중 · 초록 됨 · 주황 내가 볼 것 · 분홍 안 됨 · 회색 끝·제외.
// 태그 하나는 <Badge variant={tone}>, Badge 가 아닌 곳(타일·버튼 등)은 아래 클래스를 쓴다.
// Tailwind 가 찾을 수 있게 클래스 이름을 문자열 그대로 적는다(`bg-tone-${t}` 처럼 만들지 않는다).
export type Tone = "purple" | "blue" | "green" | "orange" | "pink" | "gray";

// 옅은 바탕 + 진한 글자
export const TONE_CLASS: Record<Tone, string> = {
  purple: "bg-tone-purple text-tone-purple-fg",
  blue: "bg-tone-blue text-tone-blue-fg",
  green: "bg-tone-green text-tone-green-fg",
  orange: "bg-tone-orange text-tone-orange-fg",
  pink: "bg-tone-pink text-tone-pink-fg",
  gray: "bg-tone-gray text-tone-gray-fg",
};

// 흰(다크는 어두운) 바탕 위의 점·글자 색 = 진한 글자 색
export const TONE_DOT: Record<Tone, string> = {
  purple: "bg-tone-purple-fg",
  blue: "bg-tone-blue-fg",
  green: "bg-tone-green-fg",
  orange: "bg-tone-orange-fg",
  pink: "bg-tone-pink-fg",
  gray: "bg-tone-gray-fg",
};
