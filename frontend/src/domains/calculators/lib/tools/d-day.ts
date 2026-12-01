const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 날짜를 자정(local) 기준으로 정규화 */
function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** target 날짜까지 남은(+) / 지난(−) 일수. today 자정과 비교. */
export function daysUntil(target: Date, today: Date = new Date()): number {
  const diff = startOfDay(target).getTime() - startOfDay(today).getTime();
  // Math.round: DST 23/25시간 경계 보정
  return Math.round(diff / MS_PER_DAY);
}

/** 일수를 D-Day 라벨로 변환. 양수=남은(D-N), 음수=지난(D+N), 0=D-DAY */
export function formatDDay(days: number): string {
  if (days === 0) return "D-DAY";
  return days > 0 ? `D-${days}` : `D+${Math.abs(days)}`;
}

/** 기준일에서 offsetDays일 만큼 떨어진 날짜 (자정 기준) */
export function dateFromOffset(base: Date, offsetDays: number): Date {
  const d = startOfDay(base);
  d.setDate(d.getDate() + offsetDays);
  return d;
}

/** 한국어 날짜 포맷 (2025년 1월 1일 수요일) */
export function formatDateKorean(d: Date): string {
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(d);
}

/** "YYYY-MM-DD" → local 자정 Date (UTC offset 왜곡 방지) */
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Date → "YYYY-MM-DD" (input[type=date] 값용) */
export function toDateString(d: Date = new Date()): string {
  const x = startOfDay(d);
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const day = String(x.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
