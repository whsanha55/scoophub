"use client";

import { useState, useCallback, useEffect } from "react";
import {
  generatePassword,
  passwordStrength,
  DEFAULT_PASSWORD_OPTIONS,
  type PasswordOptions,
} from "@/domains/calculators/lib/tools/password";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

const TOGGLES: { key: keyof Omit<PasswordOptions, "length">; label: string }[] = [
  { key: "upper", label: "대문자 (A-Z)" },
  { key: "lower", label: "소문자 (a-z)" },
  { key: "digits", label: "숫자 (0-9)" },
  { key: "symbols", label: "특수문자 (!@#)" },
];

export default function PasswordPage() {
  const [opts, setOpts] = useState<PasswordOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [pw, setPw] = useState("");
  const [copied, setCopied] = useState(false);

  const gen = useCallback(() => {
    setPw(generatePassword(opts));
    setCopied(false);
  }, [opts]);

  useEffect(() => {
    // 첫 비밀번호는 마운트 후에 생성한다. useState 초기값으로 넣으면 서버 HTML과
    // hydration 결과가 달라지고, 옵션 변경 때마다 새로 뽑아야 하므로 effect 동기화가 필요하다.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 위 이유로 의도적인 마운트 시점 setState
    gen();
  }, [gen]);

  const strength = pw ? passwordStrength(pw) : null;

  const copy = async () => {
    if (!pw) return;
    await navigator.clipboard.writeText(pw);
    setCopied(true);
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">비밀번호 생성기</h1>
        <p className="text-muted-foreground">
          안전한 무작위 비밀번호를 생성합니다. 모든 처리는 브라우저에서만 이루어집니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-5">
          <div>
            <div className="flex justify-between text-sm font-medium mb-2">
              <span>길이</span>
              <span className="tabular-nums">{opts.length}자</span>
            </div>
            <input
              type="range"
              min={4}
              max={40}
              value={opts.length}
              onChange={(e) => setOpts({ ...opts, length: Number(e.target.value) })}
              className="w-full accent-amber-600"
            />
          </div>

          <div className="space-y-2">
            {TOGGLES.map((t) => (
              <label
                key={t.key}
                className="flex items-center gap-2 text-sm cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={opts[t.key]}
                  onChange={(e) => setOpts({ ...opts, [t.key]: e.target.checked })}
                  className="accent-amber-600"
                />
                {t.label}
              </label>
            ))}
          </div>

          <button
            type="button"
            onClick={gen}
            className="w-full px-4 py-2.5 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 transition-colors cursor-pointer"
          >
            비밀번호 생성
          </button>
        </div>

        <div className="w-full md:w-1/2 space-y-4">
          <Card>
            <CardContent className="py-5">
              <p className="text-xs text-muted-foreground mb-2">생성된 비밀번호</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-lg font-mono break-all bg-muted/50 rounded px-3 py-2">
                  {pw}
                </code>
                <button
                  type="button"
                  onClick={copy}
                  className="shrink-0 px-3 py-2 text-sm rounded-md border hover:bg-accent transition-colors cursor-pointer"
                >
                  {copied ? "복사됨" : "복사"}
                </button>
              </div>
            </CardContent>
          </Card>

          {strength && (
            <Card>
              <CardContent className="py-4">
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-muted-foreground">강도</span>
                  <span className="font-medium">{strength.label}</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      strength.score >= 80
                        ? "bg-green-500"
                        : strength.score >= 60
                          ? "bg-emerald-500"
                          : strength.score >= 40
                            ? "bg-amber-500"
                            : "bg-red-500"
                    }`}
                    style={{ width: `${strength.score}%` }}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          <Link
            href="/tools"
            className="text-sm text-blue-600 dark:text-blue-400 hover:underline block"
          >
            다른 생활 도구 →
          </Link>
        </div>
      </div>
    </div>
  );
}
