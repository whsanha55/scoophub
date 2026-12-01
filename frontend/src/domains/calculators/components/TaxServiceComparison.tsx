import { Card, CardContent } from "@/components/ui/card";
import { calculateServiceCosts } from "@/domains/calculators/lib/calculators/tax/tax-service-comparison";

interface TaxServiceComparisonProps {
  refundAmount: number;
}

function formatWon(value: number): string {
  return Math.round(value).toLocaleString("ko-KR");
}

export default function TaxServiceComparison({
  refundAmount,
}: TaxServiceComparisonProps) {
  if (refundAmount <= 0) return null;

  const costs = calculateServiceCosts(refundAmount);

  return (
    <Card className="border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/50">
      <CardContent className="py-4">
        <p className="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-3">
          세금 신고 비용 참고
        </p>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">환급 대행 서비스</span>
            <span className="font-medium text-red-600 dark:text-red-400">
              약 {formatWon(costs.samjjeomsamm.typical)}원
            </span>
          </div>
          <div className="text-xs text-muted-foreground pl-2">
            (구간별 차등: {formatWon(costs.samjjeomsamm.min)}~{formatWon(costs.samjjeomsamm.max)}원)
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">SSEM</span>
            <span className="font-medium">
              {formatWon(costs.ssem)}원
            </span>
          </div>
          <div className="text-xs text-muted-foreground pl-2">
            (건당 정액, 환급액 무관)
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">세무사</span>
            <span className="font-medium">
              {formatWon(costs.taxAccountant.min)}~{formatWon(costs.taxAccountant.max)}원
            </span>
          </div>
          <div className="border-t pt-2 flex justify-between">
            <span className="font-medium">직접 계산 + 홈택스 신고</span>
            <span className="font-bold text-green-600 dark:text-green-400">0원</span>
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground mt-3">
          위 금액은 참고용이며 실제 서비스 요금과 다를 수 있습니다. 각 서비스의 최신 요금은 공식 사이트에서 확인하세요.
        </p>
      </CardContent>
    </Card>
  );
}
