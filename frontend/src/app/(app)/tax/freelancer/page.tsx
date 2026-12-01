"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import NumberInput from "@/domains/calculators/components/NumberInput";
import SearchableDropdown from "@/domains/calculators/components/SearchableDropdown";
import StepperInput from "@/domains/calculators/components/StepperInput";
import ResultCard from "@/domains/calculators/components/ResultCard";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { EXPENSE_RATES } from "@/domains/calculators/lib/data/tax/expense-rates";
import { calculateFreelancerTax } from "@/domains/calculators/lib/calculators/tax/freelancer-tax";
import {
  estimatePrepaidTax,
  estimateNationalPension,
  determineExpenseRateType,
} from "@/domains/calculators/lib/calculators/tax/auto-estimate";

const industryOptions = EXPENSE_RATES.map((e) => ({
  value: e.code,
  label: e.name,
}));

export default function FreelancerTaxPage() {
  const [revenue, setRevenue] = useState<number | undefined>();
  const [industryCode, setIndustryCode] = useState<string | undefined>();
  const [dependents, setDependents] = useState(1);
  const [prepaidTaxManual, setPrepaidTaxManual] = useState<number | undefined>();
  const [pensionManual, setPensionManual] = useState<number | undefined>();
  const [otherDeductions, setOtherDeductions] = useState<number | undefined>();

  const industry = industryCode
    ? EXPENSE_RATES.find((e) => e.code === industryCode)
    : undefined;

  const result = useMemo(() => {
    if (!revenue || !industry) return null;

    const totalRevenue = revenue * 10_000;
    const expenseRateType = determineExpenseRateType(totalRevenue, industry.threshold);
    const estimatedPrepaid = estimatePrepaidTax(totalRevenue);
    const income =
      totalRevenue -
      totalRevenue *
        (expenseRateType === "simple"
          ? industry.simpleRate
          : industry.standardRate) /
        100;
    const estimatedPension = estimateNationalPension(income);

    return calculateFreelancerTax({
      totalRevenue,
      expenseRateType,
      simpleRate: industry.simpleRate,
      standardRate: industry.standardRate,
      dependents,
      prepaidTax: prepaidTaxManual ?? estimatedPrepaid,
      nationalPension: pensionManual ?? estimatedPension,
      healthInsurance: 0,
      otherDeductions: otherDeductions ?? 0,
    });
  }, [revenue, industry, dependents, prepaidTaxManual, pensionManual, otherDeductions]);

  const estimatedPrepaid =
    revenue && industry ? estimatePrepaidTax(revenue * 10_000) : 0;

  const estimatedPension = useMemo(() => {
    if (!revenue || !industry) return 0;
    const totalRevenue = revenue * 10_000;
    const expenseRateType = determineExpenseRateType(totalRevenue, industry.threshold);
    const income =
      totalRevenue -
      totalRevenue *
        (expenseRateType === "simple"
          ? industry.simpleRate
          : industry.standardRate) /
        100;
    return estimateNationalPension(income);
  }, [revenue, industry]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6 mt-4">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">
          프리랜서 세금 계산기
        </h1>
        <p className="text-muted-foreground">
          세금 신고 전에, 무료로 미리 확인하세요. 연간 총수입과 업종만 입력하면
          예상 환급액을 바로 확인할 수 있습니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Input */}
        <div className="w-full md:w-1/2 space-y-4">
          <NumberInput
            label="연간 총수입"
            value={revenue}
            onChange={setRevenue}
            suffix="만원"
            placeholder="예: 5000"
          />

          <SearchableDropdown
            label="업종"
            options={industryOptions}
            value={industryCode}
            onChange={setIndustryCode}
            placeholder="업종 검색 (예: 개발자, 배달)"
          />

          {industry && (
            <div className="text-xs text-muted-foreground p-2 bg-muted/50 rounded">
              적용 경비율:{" "}
              {revenue &&
              determineExpenseRateType(
                revenue * 10_000,
                industry.threshold
              ) === "simple"
                ? `단순경비율 ${industry.simpleRate}%`
                : `기준경비율 ${industry.standardRate}%`}
            </div>
          )}

          <StepperInput
            label="부양가족 수 (본인 포함)"
            value={dependents}
            onChange={setDependents}
            min={1}
            max={10}
          />

          <NumberInput
            label="기납부세액 (3.3%)"
            value={prepaidTaxManual ?? estimatedPrepaid}
            onChange={setPrepaidTaxManual}
            estimated={
              prepaidTaxManual === undefined && estimatedPrepaid > 0
            }
          />

          <NumberInput
            label="국민연금 납부액 (연간)"
            value={pensionManual ?? estimatedPension}
            onChange={setPensionManual}
            estimated={pensionManual === undefined && estimatedPension > 0}
          />

          <NumberInput
            label="기타 소득공제"
            value={otherDeductions}
            onChange={setOtherDeductions}
            helpText="주택자금, 기부금 등"
          />
        </div>

        {/* Result */}
        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              <ResultCard
                label={result.isRefund ? "예상 환급액" : "추가 납부액"}
                amount={result.refundOrPayment}
                isRefund={result.isRefund}
                size="large"
              />

              <BreakdownTable
                title="단계별 계산 과정"
                rows={[
                  {
                    label: "총수입",
                    value: revenue! * 10_000,
                    highlight: false,
                  },
                  {
                    label: "(-) 필요경비",
                    value: result.expenses,
                    indent: true,
                  },
                  {
                    label: "= 소득금액",
                    value: result.income,
                    highlight: true,
                  },
                  {
                    label: "(-) 인적공제",
                    value: result.personalExemption,
                    indent: true,
                  },
                  {
                    label: "(-) 국민연금",
                    value: result.pensionDeduction,
                    indent: true,
                  },
                  {
                    label: "= 과세표준",
                    value: result.taxableIncome,
                    highlight: true,
                  },
                  {
                    label: "산출세액",
                    value: result.calculatedTax,
                  },
                  {
                    label: "(-) 세액공제",
                    value: result.taxCredit,
                    indent: true,
                  },
                  {
                    label: "= 결정세액",
                    value: result.determinedTax,
                    highlight: true,
                  },
                  {
                    label: "(+) 지방소득세",
                    value: result.localTax,
                    indent: true,
                  },
                  {
                    label: "= 총 결정세액",
                    value: result.totalTax,
                    highlight: true,
                  },
                  {
                    label: "(-) 기납부세액",
                    value: result.prepaidTax,
                  },
                  {
                    label: result.isRefund
                      ? "= 환급액"
                      : "= 추가납부액",
                    value: Math.abs(result.refundOrPayment),
                    highlight: true,
                  },
                ]}
              />

              <div className="flex flex-col gap-2 mt-4">
                <Link
                  href="/tax/income-tax"
                  className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
                >
                  더 정밀하게 계산하기 →
                </Link>
                <Link
                  href="/tax/combined-income"
                  className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
                >
                  직장+부업 소득이 있나요? →
                </Link>
                <Link
                  href="/tax/national-pension"
                  className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
                >
                  이 소득으로 국민연금 수령액 확인 →
                </Link>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">
                총수입과 업종을 입력하면 결과가 표시됩니다
              </p>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground mt-8">
        본 계산기의 결과는 참고용이며, 정확한 세액은 관할 세무서에
        확인하세요.
      </p>
    </div>
  );
}
