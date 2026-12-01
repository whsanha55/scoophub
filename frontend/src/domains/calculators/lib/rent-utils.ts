// Utilities replacing @vibe/shared for rent calculators

export function formatNumber(value: number): string {
  return value.toLocaleString("ko-KR");
}

export function formatManwon(value: number): string {
  if (value >= 10000) {
    const eok = Math.floor(value / 10000);
    const rest = value % 10000;
    return rest > 0
      ? `${eok}억 ${formatNumber(rest)}만원`
      : `${eok}억원`;
  }
  return `${formatNumber(Math.round(value))}만원`;
}
