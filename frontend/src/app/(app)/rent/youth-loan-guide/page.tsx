import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";

const products = [
  {
    name: "청년버팀목 전세대출",
    rate: "연 1.5~2.1%",
    limit: "수도권 1.5억 / 지방 1억",
    age: "만 19~34세",
    income: "연소득 5천만원 이하",
  },
  {
    name: "중기청 전세대출",
    rate: "연 1.0~1.2%",
    limit: "1억원",
    age: "만 19~34세",
    income: "연소득 3,600만원 이하",
  },
  {
    name: "일반 전세대출 (은행)",
    rate: "연 3.5~5.0%",
    limit: "담보의 80% 이내",
    age: "제한 없음",
    income: "소득기준 없음 (심사 기반)",
  },
];

const checklist = [
  "만 19세 이상 ~ 만 34세 이하",
  "무주택자",
  "연소득 5천만원 이하 (중기청은 3,600만원 이하)",
  "임차보증금 수도권 3억 / 지방 2억 이하",
  "전용면적 85㎡ 이하",
  "순자산 3.61억원 이하",
  "중기청: 중소·중견기업 재직자 또는 청년창업자",
];

export default function YouthLoanGuidePage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">청년 전세대출 가이드</h1>
        <p className="text-muted-foreground">청년 전세대출 상품 비교 및 자격 판정</p>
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
                  <th className="pb-2 pr-4 font-medium">나이기준</th>
                  <th className="pb-2 font-medium">소득기준</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.name} className="border-b last:border-0">
                    <td className="py-3 pr-4 font-medium">{p.name}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{p.rate}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{p.limit}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{p.age}</td>
                    <td className="py-3 text-muted-foreground">{p.income}</td>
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
            청년 전세대출 신청을 위한 주요 자격 조건입니다. 상품에 따라 세부 조건이 다를 수 있습니다.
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
