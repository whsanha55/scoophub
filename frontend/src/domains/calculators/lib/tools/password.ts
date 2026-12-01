import { secureRandomInt } from "./random";

export interface PasswordOptions {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
}

export const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: 16,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
};

const SETS = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?",
};

/** 옵션 기반 무작위 비밀번호 생성 (crypto). */
export function generatePassword(opts: PasswordOptions): string {
  let charset = "";
  if (opts.upper) charset += SETS.upper;
  if (opts.lower) charset += SETS.lower;
  if (opts.digits) charset += SETS.digits;
  if (opts.symbols) charset += SETS.symbols;
  if (!charset) charset = SETS.lower;

  let pw = "";
  for (let i = 0; i < opts.length; i++) {
    pw += charset[secureRandomInt(charset.length)];
  }
  return pw;
}

export interface PasswordStrength {
  score: number; // 0~100
  label: string;
  color: string;
}

/** 비밀번호 강도 평가 (길이 + 문자종류 다양성). */
export function passwordStrength(pw: string): PasswordStrength {
  const lengthScore = Math.min(pw.length, 20) * 4;
  const variety = [
    /[a-z]/.test(pw),
    /[A-Z]/.test(pw),
    /[0-9]/.test(pw),
    /[^a-zA-Z0-9]/.test(pw),
  ].filter(Boolean).length;
  const score = Math.min(lengthScore + variety * 10, 100);

  if (score >= 80) return { score, label: "매우 강함", color: "green" };
  if (score >= 60) return { score, label: "강함", color: "emerald" };
  if (score >= 40) return { score, label: "보통", color: "amber" };
  return { score, label: "약함", color: "red" };
}
