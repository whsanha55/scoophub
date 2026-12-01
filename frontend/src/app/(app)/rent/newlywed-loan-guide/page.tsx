import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";

const products = [
  {
    name: "신혼부부 전용 전세대출",
    rate: "연 1.5~2.1%",
    limit: "수도권 3억 / 지방 2억",
    income: "부부합산 연소득 6천만원 이하",
    period: "2년 (4회 연장, 최장 10년)",
  },
  {
    name: "버팀목 전세대출 (신혼가구)",
    rate: "연 1.5~2.1%",
    limit: "수도권 3억 / 지방 2억",
    income: "부부합산 연소득 6천만원 이하",
    period: "2년 (4회 연장, 최장 10년)",
  },
  {
    name: "일반 전세대출 (은행)",
    rate: "연 3.5~5.0%",
    limit: "담보의 80% 이내",
    income: "소득기준 없음 (심사 기반)",
    period: "은행별 상이 (통상 2년)",
  },
];

const checklist = [
  "혼인신고 후 7년 이내 (또는 3개월 이내 예정)",
  "부부합산 연소득 6천만원 이하",
  "무주택 세대주 (배우자 포함)",
  "임차보증금 수도권 3억 / 지방 2억 이하",
  "전용면적 85㎡ 이하",
  "부부합산 순자산 3.61억원 이하",
];

export default function NewlywedLoanGuidePage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">신혼부부 전세대출 가이드</h1>
        <p className="text-muted-foreground">신혼부부 전세대출 상품 비교 및 자격 판정</p>
      </div>

      <Card>
        <CardHeader><CardTitle>상품 비교</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="pb-2 pr-4 font-medium">상품명</th>
                  <th className="pb-2 pr-4 font-medium">금리</th>
                  <th className="pb-2 pr-4 font-medium">한도</th>
                  <th className="pb-2 pr-4 font-medium">소득기준</th>
                  <th className="pb-2 font-medium">기간</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.name} className="border-b last:border-0">
                    <td className="py-3 pr-4 font-medium">{p.name}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{p.rate}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{p.limit}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{p.income}</td>
                    <td className="py-3 text-muted-foreground">{p.period}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader><CardTitle>자격 조건 체크리스트</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            신혼부부 전용 전세대출 신청을 위한 주요 자격 조건입니다. 모든 항목을 충족해야 합니다.
          </p>
          <ul className="space-y-2">
            {checklist.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                <span className="mt-0.5 shrink-0 h-4 w-4 rounded border border-muted-foreground/30" />
                {item}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
