"use client";

import Link from "next/link";

const FAQ_ITEMS = [
  {
    question: "원리금균등상환이란?",
    answer: "매월 동일한 금액(원금+이자)을 납부하는 방식입니다. 초기에는 이자 비중이 높고, 시간이 지날수록 원금 비중이 높아집니다. 월 납입금이 일정하여 가계 예산 관리에 유리합니다.",
  },
  {
    question: "원금균등상환이란?",
    answer: "매월 동일한 원금에 잔액에 대한 이자를 더해 납부하는 방식입니다. 초기 납입금이 크지만 점차 줄어들며, 총 이자가 원리금균등보다 적습니다.",
  },
  {
    question: "만기일시상환이란?",
    answer: "매월 이자만 납부하고, 만기에 원금을 일시 상환하는 방식입니다. 월 납입금이 가장 적지만 총 이자가 가장 많습니다.",
  },
  {
    question: "어떤 상환방식이 유리한가요?",
    answer: "총 이자가 적은 건 원금균등이 유리하지만, 초기 부담이 큽니다. 월 납입금을 일정하게 유지하려면 원리금균등이 적합합니다. 단기 자금 운용이 목적이면 만기일시도 고려할 수 있습니다.",
  },
];

const METHOD_CARDS = [
  {
    title: "원리금균등상환",
    description: "매월 동일한 금액 납부",
    pros: ["월 납입금 일정", "예산 관리 용이", "초기 부담 적음"],
    cons: ["총 이자 많음", "초기 원금 상환 느림"],
    suitable: "월 납입금을 예측 가능하게 관리하고 싶은 분",
  },
  {
    title: "원금균등상환",
    description: "매월 동일한 원금 + 잔액 이자",
    pros: ["총 이자 적음", "원금 빠른 상환"],
    cons: ["초기 납입금 큼", "초기 부담 큼"],
    suitable: "초기에 여유 자금이 있고 총 이자를 줄이고 싶은 분",
  },
  {
    title: "만기일시상환",
    description: "매월 이자만, 만기에 원금 상환",
    pros: ["월 납입금 최소", "초기 부담 최소"],
    cons: ["총 이자 최대", "만기 시 원금 부담"],
    suitable: "단기 대출, 만기 전 상환 예정인 분",
  },
];

export default function RepaymentMethodsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-bold mb-2">대출 상환방식 비교</h1>
        <p className="text-muted-foreground">
          3가지 대출 상환방식의 차이점, 장단점, 상황별 추천을 쉽게 설명합니다.
        </p>
      </div>

      <div className="space-y-6">
        {METHOD_CARDS.map((method) => (
          <div key={method.title} className="p-6 bg-card rounded-lg border space-y-4">
            <div>
              <h2 className="text-xl font-semibold">{method.title}</h2>
              <p className="text-sm text-muted-foreground">{method.description}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h3 className="text-sm font-medium text-green-600 dark:text-green-400 mb-2">장점</h3>
                <ul className="space-y-1">
                  {method.pros.map((p) => (
                    <li key={p} className="text-sm flex items-start gap-2">
                      <span className="text-green-500 mt-0.5">✓</span>{p}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-medium text-red-600 dark:text-red-400 mb-2">단점</h3>
                <ul className="space-y-1">
                  {method.cons.map((c) => (
                    <li key={c} className="text-sm flex items-start gap-2">
                      <span className="text-red-500 mt-0.5">✗</span>{c}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              <strong>추천:</strong> {method.suitable}
            </p>
          </div>
        ))}
      </div>

      {/* FAQ */}
      <div className="space-y-4">
        <h2 className="text-2xl font-bold">자주 묻는 질문</h2>
        {FAQ_ITEMS.map((faq) => (
          <div key={faq.question} className="p-4 bg-card rounded-lg border">
            <h3 className="font-semibold mb-2">{faq.question}</h3>
            <p className="text-sm text-muted-foreground">{faq.answer}</p>
          </div>
        ))}
      </div>

      {/* 링크 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link href="/loan/dsr"
          className="block p-4 rounded-lg border hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950 transition">
          <h3 className="font-semibold text-blue-600 dark:text-blue-400">DSR 계산기</h3>
          <p className="text-sm text-muted-foreground mt-1">나의 총상환원리금 비율을 확인하세요.</p>
        </Link>
        <Link href="/loan/prepayment-fee"
          className="block p-4 rounded-lg border hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950 transition">
          <h3 className="font-semibold text-blue-600 dark:text-blue-400">중도상환수수료 계산</h3>
          <p className="text-sm text-muted-foreground mt-1">조기 상환 시 수수료를 미리 확인하세요.</p>
        </Link>
      </div>
    </div>
  );
}
