import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";

const steps = [
  {
    step: 1,
    title: "내용증명 발송",
    description: "임대인에게 보증금 반환을 공식적으로 요청하는 첫 단계입니다. 우체국에서 내용증명 우편을 발송하여 반환 의사를 명확히 기록으로 남깁니다.",
    deadline: "계약 만료 후 즉시",
    cost: "약 5,000~10,000원 (우체국 수수료)",
    tip: "내용증명은 법적 효력이 있는 증거가 됩니다. 반환 기한(통상 14일)을 명시하세요.",
  },
  {
    step: 2,
    title: "임차권등기명령 신청",
    description: "이사를 나가더라도 대항력과 우선변제권을 유지할 수 있도록 법원에 임차권등기명령을 신청합니다.",
    deadline: "내용증명 발송 후 반환 불이행 시",
    cost: "인지대 1,000원 + 송달료 약 5,000원 + 등록면허세 7,200원",
    tip: "관할 법원에 신청하며, 보통 1~2주 내 결정됩니다. 이사 전 반드시 신청하세요.",
  },
  {
    step: 3,
    title: "지급명령 신청 (독촉절차)",
    description: "법원에 지급명령을 신청하면, 임대인에게 보증금 지급을 명하는 결정이 내려집니다. 소송보다 빠르고 비용이 저렴합니다.",
    deadline: "내용증명 후 14일 경과 시",
    cost: "소가의 1/10 인지대 (예: 보증금 1억 → 인지대 약 25,000원)",
    tip: "임대인이 이의신청하면 민사소송으로 전환됩니다. 이의 없으면 약 2주 내 확정됩니다.",
  },
  {
    step: 4,
    title: "보증보험 청구 (HUG/SGI)",
    description: "전세보증금반환보증에 가입한 경우, 보증기관에 보증금 반환을 청구할 수 있습니다. 보증기관이 먼저 지급하고 임대인에게 구상권을 행사합니다.",
    deadline: "계약 만료 후 1개월 이내 청구 권장",
    cost: "무료 (이미 보증료 납부 완료)",
    tip: "HUG 가입자는 안심전세포털(khug.or.kr)에서, SGI 가입자는 서울보증보험 홈페이지에서 청구 가능합니다.",
  },
];

const faqs = [
  { question: "보증금을 돌려받을 수 있는 시효는 얼마인가요?", answer: "보증금 반환 청구권의 소멸시효는 10년입니다. 다만, 빠르게 대응할수록 회수 가능성이 높아지므로 지체 없이 조치하는 것이 좋습니다." },
  { question: "임대인이 연락이 안 되면 어떻게 하나요?", answer: "내용증명을 등기우편으로 발송하면 됩니다. 수취 여부와 관계없이 발송 사실 자체가 법적 증거가 됩니다. 이후 임차권등기명령과 지급명령을 진행하세요." },
  { question: "전세보증금반환보증에 가입하지 않았으면 어떻게 하나요?", answer: "내용증명 → 임차권등기명령 → 지급명령(또는 민사소송) 순서로 진행합니다. 대한법률구조공단(132)에서 무료 법률상담도 가능합니다." },
  { question: "소송 없이 보증금을 돌려받을 수 있나요?", answer: "지급명령(독촉절차)은 소송이 아닌 간이절차로, 임대인이 이의하지 않으면 빠르게 확정됩니다. 또한 임대차분쟁조정위원회를 통한 조정도 가능합니다." },
  { question: "임차권등기 후 이사해도 괜찮나요?", answer: "네, 임차권등기가 완료되면 이사를 하더라도 대항력과 우선변제권이 유지됩니다. 새로운 곳에 전입신고를 해도 기존 권리가 보호됩니다." },
];

export default function DepositReturnGuidePage() {
  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">보증금 돌려받기 가이드</h1>
        <p className="text-muted-foreground">보증금 미반환 시 단계별 대응 방법</p>
      </div>

      <div className="space-y-4">
        {steps.map((s) => (
          <Card key={s.step}>
            <CardHeader>
              <CardDescription>Step {s.step}</CardDescription>
              <CardTitle className="text-lg">{s.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{s.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                <div className="rounded-md bg-muted/50 p-3"><span className="font-medium">기한: </span>{s.deadline}</div>
                <div className="rounded-md bg-muted/50 p-3"><span className="font-medium">비용: </span>{s.cost}</div>
              </div>
            </CardContent>
            <CardFooter>
              <p className="text-xs text-muted-foreground"><strong>TIP:</strong> {s.tip}</p>
            </CardFooter>
          </Card>
        ))}
      </div>

      <div className="mt-10">
        <h2 className="text-xl font-bold mb-4">자주 묻는 질문</h2>
        <div className="space-y-3">
          {faqs.map((faq, i) => (
            <Card key={i}>
              <CardHeader><CardTitle className="text-sm">Q. {faq.question}</CardTitle></CardHeader>
              <CardContent><p className="text-sm text-muted-foreground">{faq.answer}</p></CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
