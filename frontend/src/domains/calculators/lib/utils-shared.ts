/**
 * Local replacements for @vibe/shared utilities
 */

/** Format number as Korean won string */
export function formatKRW(amount: number): string {
  if (amount >= 100000000) {
    const eok = Math.floor(amount / 100000000);
    const man = Math.floor((amount % 100000000) / 10000);
    if (man > 0) return `${eok}억 ${man.toLocaleString()}원`;
    return `${eok}억원`;
  }
  if (amount >= 10000) {
    return `${Math.floor(amount / 10000).toLocaleString()}만 ${(amount % 10000).toLocaleString()}원`;
  }
  return `${amount.toLocaleString()}원`;
}

/** Simple share button - copies URL with params to clipboard */
export function shareUrl(params: Record<string, string | number | boolean | undefined>) {
  if (typeof window === "undefined") return;
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      searchParams.set(key, String(value));
    }
  }
  const url = `${window.location.origin}${window.location.pathname}?${searchParams.toString()}`;
  navigator.clipboard.writeText(url).catch(() => {});
}

/** Decode share params from URL search params */
export function decodeShareParams(searchParams: URLSearchParams): Record<string, string> {
  const result: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}
