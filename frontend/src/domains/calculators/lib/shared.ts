/**
 * Simple URL param decoder for share links.
 * Parses numeric query params into a key-value record.
 */
export function decodeShareParams(
  params: URLSearchParams
): Record<string, string> {
  const result: Record<string, string> = {};
  params.forEach((value, key) => {
    if (value) result[key] = value;
  });
  return result;
}

export function formatKRW(value: number): string {
  return Math.round(value).toLocaleString("ko-KR");
}

export function formatWonToManwon(value: number): string {
  return (value / 10_000).toLocaleString("ko-KR");
}
