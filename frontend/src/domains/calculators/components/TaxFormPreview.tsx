"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { FreelancerTaxResult } from "@/domains/calculators/lib/calculators/tax/freelancer-tax";

interface TaxFormPreviewProps {
  result: FreelancerTaxResult;
  totalRevenue: number;
}

function formatWon(value: number): string {
  return Math.round(value).toLocaleString("ko-KR");
}

export default function TaxFormPreview({
  result,
  totalRevenue,
}: TaxFormPreviewProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const fields = [
    { label: "총수입금액", value: totalRevenue },
    { label: "필요경비", value: result.expenses },
    { label: "소득금액", value: result.income },
    { label: "소득공제 합계", value: result.totalDeduction },
    { label: "과세표준", value: result.taxableIncome },
    { label: "산출세액", value: result.calculatedTax },
    { label: "세액공제", value: result.taxCredit },
    { label: "결정세액", value: result.determinedTax },
    { label: "지방소득세", value: result.localTax },
    { label: "기납부세액", value: result.prepaidTax },
    {
      label: result.isRefund ? "환급세액" : "추가납부세액",
      value: Math.abs(result.refundOrPayment),
      highlight: true,
    },
  ];

  async function handleDownload() {
    setIsDownloading(true);
    setDownloadError(false);
    try {
      const html2canvas = (await import("html2canvas")).default;
      const element = formRef.current;
      if (!element) return;

      const canvas = await html2canvas(element, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
      });

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );

      if (!blob) throw new Error("Blob creation failed");

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gonamu-tax-preview-${new Date().toISOString().slice(0, 10)}.png`;
      a.click();
      URL.revokeObjectURL(url);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).gtag?.("event", "tax_preview_download", {
        event_category: "engagement",
      });
    } catch {
      setDownloadError(true);
    } finally {
      setIsDownloading(false);
    }
  }

  function handleCopyText() {
    const text = fields
      .map((f) => `${f.label}: ${formatWon(f.value)}원`)
      .join("\n");
    navigator.clipboard.writeText(text).catch(() => {});

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).gtag?.("event", "tax_preview_link_copy", {
      event_category: "engagement",
    });
  }

  if (!isOpen) {
    return (
      <Button
        variant="outline"
        className="w-full"
        onClick={() => setIsOpen(true)}
      >
        홈택스 양식으로 보기
      </Button>
    );
  }

  return (
    <div className="space-y-3">
      <div
        ref={formRef}
        className="bg-white text-black p-4 rounded border border-gray-300"
      >
        <div className="text-center mb-3 pb-2 border-b border-gray-400">
          <p className="text-[10px] text-gray-500">참고용 미리보기</p>
          <p className="text-sm font-bold">종합소득세 확정신고 요약</p>
          <p className="text-[10px] text-gray-400">
            (서식 40 핵심 항목 기준)
          </p>
        </div>

        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-300 px-2 py-1 text-left font-medium text-xs">
                항목
              </th>
              <th className="border border-gray-300 px-2 py-1 text-right font-medium text-xs">
                금액 (원)
              </th>
            </tr>
          </thead>
          <tbody>
            {fields.map((field) => (
              <tr
                key={field.label}
                className={field.highlight ? "bg-blue-50" : ""}
              >
                <td
                  className={`border border-gray-300 px-2 py-1 text-xs ${field.highlight ? "font-bold" : ""}`}
                >
                  {field.label}
                </td>
                <td
                  className={`border border-gray-300 px-2 py-1 text-right text-xs tabular-nums ${
                    field.highlight
                      ? result.isRefund
                        ? "font-bold text-green-700"
                        : "font-bold text-red-700"
                      : ""
                  }`}
                >
                  {formatWon(field.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="text-[9px] text-gray-400 mt-2 text-center">
          이 미리보기는 참고용이며 실제 홈택스 신고서와 다를 수 있습니다.
          정확한 신고는 홈택스(hometax.go.kr)를 이용하세요.
        </p>
        <p className="text-[9px] text-gray-400 text-center">
          tax.gonamu.com
        </p>
      </div>

      <div className="flex gap-2">
        <Button
          variant="default"
          size="sm"
          onClick={handleDownload}
          disabled={isDownloading}
          className="flex-1"
        >
          {isDownloading ? "생성 중..." : "이미지 다운로드"}
        </Button>
        {downloadError && (
          <Button variant="outline" size="sm" onClick={handleCopyText} className="flex-1">
            텍스트로 복사
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsOpen(false)}
        >
          닫기
        </Button>
      </div>
    </div>
  );
}
