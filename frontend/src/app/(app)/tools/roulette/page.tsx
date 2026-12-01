"use client";

import { useRef, useState, useEffect } from "react";
import Link from "next/link";

const COLORS = [
  "#f59e0b",
  "#f97316",
  "#ef4444",
  "#ec4899",
  "#8b5cf6",
  "#3b82f6",
  "#10b981",
  "#14b8a6",
  "#84cc16",
  "#eab308",
];

const inputClass =
  "w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring";

export default function RoulettePage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [items, setItems] = useState<string[]>([
    "당첨",
    "꽝",
    "한 번 더",
    "다음 기회",
  ]);
  const [input, setInput] = useState("");
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const n = Math.max(items.length, 1);
  const arc = (Math.PI * 2) / n;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 4;
    ctx.clearRect(0, 0, size, size);
    items.forEach((it, i) => {
      const start = angle + i * arc;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, start + arc);
      ctx.closePath();
      ctx.fillStyle = COLORS[i % COLORS.length];
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + arc / 2);
      ctx.textAlign = "right";
      ctx.fillStyle = "#fff";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(it, r - 8, 4);
      ctx.restore();
    });
    // 중심점
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
  }, [items, angle, arc, n]);

  const spin = () => {
    if (spinning || items.length === 0) return;
    setSpinning(true);
    setResult(null);
    const winIdx = Math.floor(Math.random() * items.length);
    // winIdx 중심각이 포인터(12시 = 3π/2)에 오도록 target 계산
    let target = Math.PI * 1.5 - winIdx * arc - arc / 2;
    target = ((target % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    target += Math.PI * 2 * 5; // 최소 5바퀴
    const startAngle = angle;
    const t0 = performance.now();
    const dur = 4000;
    const step = (t: number) => {
      const p = Math.min((t - t0) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setAngle(startAngle + (target - startAngle) * eased);
      if (p < 1) requestAnimationFrame(step);
      else {
        setResult(items[winIdx]);
        setSpinning(false);
      }
    };
    requestAnimationFrame(step);
  };

  const addItem = () => {
    const v = input.trim();
    if (!v || items.length >= 10) return;
    setItems([...items, v]);
    setInput("");
  };
  const removeItem = (i: number) => setItems(items.filter((_, idx) => idx !== i));

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">룰렛 돌리기</h1>
        <p className="text-muted-foreground">
          항목을 추가하고 룰렛을 돌려 무작위로 하나를 추첨합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 flex flex-col items-center gap-4">
          <div className="relative">
            <canvas ref={canvasRef} width={280} height={280} className="max-w-full" />
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 text-amber-600 text-2xl leading-none">
              ▼
            </div>
          </div>
          <button
            type="button"
            onClick={spin}
            disabled={spinning || items.length === 0}
            className="px-6 py-2.5 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {spinning ? "돌리는 중…" : "돌리기"}
          </button>
          {result && (
            <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
              결과: {result}
            </p>
          )}
        </div>

        <div className="w-full md:w-1/2 space-y-3">
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addItem()}
              placeholder="항목 입력 (최대 10개)"
              className={inputClass}
            />
            <button
              type="button"
              onClick={addItem}
              className="shrink-0 px-4 rounded-md border hover:bg-accent transition-colors cursor-pointer text-sm"
            >
              추가
            </button>
          </div>
          <ul className="space-y-1">
            {items.map((it, i) => (
              <li
                key={i}
                className="flex justify-between items-center text-sm px-3 py-2 rounded-md border"
              >
                <span className="flex items-center gap-2">
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ backgroundColor: COLORS[i % COLORS.length] }}
                  />
                  {it}
                </span>
                <button
                  type="button"
                  onClick={() => removeItem(i)}
                  className="text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label={`${it} 삭제`}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Link
        href="/tools"
        className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-6"
      >
        다른 생활 도구 →
      </Link>
    </div>
  );
}
