import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { BrandMark, BrandSymbol } from "@/components/brand";

// 첫 화면(/): 처음 온 발신인 후보(복지기관 담당자·보호자)를 위한 소개 (12/27, 허들링 3주차 랜딩).
// 어르신은 발신인이 연결해 드리므로 이 화면에 오지 않는다. 로그인한 발신인은 proxy.ts가 /today로 보낸다.
// 화면 속 이름·날짜는 예시다. 김순자님 같은 실제 기록은 쓰지 않는다.

export const metadata: Metadata = {
  title: "통장안부 — 자동이체 다음 날, 어르신께 안부를",
  description:
    "매달 나가는 돈이 잘 나갔는지 어르신께 버튼 하나로 여쭙고, 확인이 안 되면 정해 두신 분께 안부 전화를 부탁드려요.",
  openGraph: {
    title: "통장안부 — 자동이체 다음 날, 어르신께 안부를",
    description: "어르신께 '잘 나갔나요?'를 여쭙고, 확인이 안 되면 정해 두신 분께 안부 전화를 부탁드려요.",
    locale: "ko_KR",
    type: "website",
  },
};

// 함께 써 보기 신청 주소 (설문 폼 등). 정해지면 Vercel 환경 변수에 넣는다. 연락처는 저장소에 넣지 않는다.
const JOIN_URL = process.env.NEXT_PUBLIC_JOIN_URL;

function Actions() {
  return (
    <div className="flex flex-col items-start gap-3">
      {JOIN_URL ? (
        <a
          href={JOIN_URL}
          className="inline-flex min-h-12 items-center rounded-[10px] bg-ink px-6 text-lg font-bold text-white transition duration-100 ease-out active:scale-[0.98]"
        >
          함께 써 보기 신청
        </a>
      ) : (
        <p className="text-base">2027년 1월부터 복지관과 함께 시험하고 있어요.</p>
      )}
      <Link href="/today" className="py-2 text-base underline underline-offset-4">
        이미 계정이 있어요 · 로그인
      </Link>
    </div>
  );
}

// 아이폰 테두리 안에 화면을 작게. 아래 1/3은 잘라서 위 2/3만 보인다.
function Phone({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <div className="mx-auto w-[260px] overflow-hidden rounded-t-[40px] bg-[#111] px-[10px] pt-[10px]">
      <div
        className={`relative h-[380px] overflow-hidden rounded-t-[31px] ${dark ? "bg-[#2b2522] text-white" : "bg-white text-ink"}`}
      >
        <div className="flex justify-between px-6 pt-3 text-[11px] font-medium">
          <span>9:41</span>
          <span>●●●</span>
        </div>
        {children}
      </div>
    </div>
  );
}

// 화면 세 장 중 한 장 (globals.css의 lp-f1~3)
function Frame({ n, children }: { n: 1 | 2 | 3; children: ReactNode }) {
  return <div className={`lp-f${n} absolute inset-x-0 top-8 flex flex-col gap-2.5 px-4`}>{children}</div>;
}

// 손가락이 누르는 자리
function Tap({ className }: { className: string }) {
  return <span aria-hidden className={`lp-tap absolute h-11 w-11 rounded-full bg-ink ${className}`} />;
}

const mBtn = "rounded-xl border-2 px-3 py-2.5 text-center text-[15px] font-bold";

function ElderMock() {
  return (
    <Phone>
      <Frame n={1}>
        <p className="text-lg font-bold leading-snug">이정순 님, 안녕하세요.</p>
        <div className="rounded-xl border-2 border-ink p-2.5 text-[15px] font-medium leading-snug">
          어제(1월 10일) ○○은행에서 관리비가 잘 나갔나요?
        </div>
        <div className={`${mBtn} border-primary bg-primary text-white`}>나갔어요</div>
        <div className={`${mBtn} border-ink`}>아직 안 나갔어요</div>
        <div className={`${mBtn} border-ink`}>모르겠어요</div>
      </Frame>
      <Tap className="left-[100px] top-[196px]" />
      <Frame n={2}>
        <p className="text-lg font-bold leading-snug">이정순 님, 안녕하세요.</p>
        <div className="rounded-xl border-2 border-ink p-2.5 text-[15px] font-medium leading-snug">
          어제(1월 10일) ○○은행에서 관리비가 잘 나갔나요?
        </div>
        <div className={`${mBtn} border-ink bg-ink text-white`}>✓ 나갔어요</div>
        <div className={`${mBtn} border-ink`}>아직 안 나갔어요</div>
        <div className={`${mBtn} border-ink`}>모르겠어요</div>
      </Frame>
      <Frame n={3}>
        <div className="rounded-xl border-2 border-ink bg-primary-soft p-3 text-[15px] leading-snug">
          <p className="font-bold">✓ 1월 10일 관리비: &apos;나갔어요&apos;라고 알려 주셨어요.</p>
          <p className="mt-1">알려 주셔서 고마워요. 좋은 하루 보내세요.</p>
          <div className={`${mBtn} mt-2 border-ink bg-white`}>잘못 눌렀어요</div>
        </div>
      </Frame>
    </Phone>
  );
}

function SenderMock() {
  const row = "rounded-xl border-2 p-2.5 text-[13px] leading-snug";
  return (
    <Phone>
      <Frame n={1}>
        <p className="flex items-center gap-2 text-base font-bold">
          <BrandSymbol size={20} /> 오늘
        </p>
        <p className="text-sm font-bold">지금 할 일</p>
        <div className={`${row} border-ink`}>
          <b>이정순 님 · 관리비 1월 10일</b>
          <br />
          어르신 말씀: 모르겠어요 · 7일째
          <br />
          <span className="font-bold">→ 지정인께 안부 전화 부탁 문자</span>
        </div>
        <div className={`${row} border-line`}>최영호 님 · 보험료 1월 12일 — 답 기다림</div>
      </Frame>
      <Tap className="left-[96px] top-[130px]" />
      <Frame n={2}>
        <p className="text-sm font-bold">지정인께 보낼 문자</p>
        <div className="rounded-xl bg-paper p-2.5 text-[12.5px] leading-relaxed">
          &lt;이정순님 통장안부&gt;
          <br />
          이정순님이 챙겨 달라고 해 두신 1월 10일 ○○은행 관리비 자동이체 출금이 7일째 확인되지 않았습니다.
          <br />
          오늘 안부 전화 한번 부탁드려요.
        </div>
        <div className="flex gap-2">
          <span className="rounded-lg bg-ink px-3 py-2 text-[13px] font-medium text-white">문자 보내기</span>
          <span className="rounded-lg border border-ink px-3 py-2 text-[13px]">문안 복사</span>
        </div>
      </Frame>
      <Frame n={3}>
        <p className="flex items-center gap-2 text-base font-bold">
          <BrandSymbol size={20} /> 오늘
        </p>
        <p className="text-sm font-bold">지금 할 일</p>
        <div className={`${row} border-line`}>
          이정순 님 · 관리비 — 지정인께 문자 보냄 (1월 17일)
        </div>
        <div className={`${row} border-line`}>최영호 님 · 보험료 1월 12일 — 답 기다림</div>
        <p className="text-[13px] font-medium">지금 챙길 일은 여기까지예요.</p>
      </Frame>
    </Phone>
  );
}

function GuardianMock() {
  const bubble = "max-w-[88%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed";
  return (
    <Phone>
      <Frame n={1}>
        <p className="text-center text-sm font-bold">발신인 (복지관)</p>
        <p className="text-center text-[11px]">문자 메시지 · 오늘 오전 10:12</p>
      </Frame>
      <Frame n={2}>
        <p className="text-center text-sm font-bold">발신인 (복지관)</p>
        <div className={`${bubble} bg-paper`}>
          &lt;이정순님 통장안부&gt;
          <br />
          이정순님이 챙겨 달라고 해 두신 1월 10일 ○○은행 관리비 자동이체 출금이 7일째 확인되지 않았습니다.
          <br />
          오늘 안부 전화 한번 부탁드려요.
        </div>
      </Frame>
      <Frame n={3}>
        <p className="text-center text-sm font-bold">발신인 (복지관)</p>
        <div className={`${bubble} bg-paper`}>
          &lt;이정순님 통장안부&gt;
          <br />
          … 오늘 안부 전화 한번 부탁드려요.
        </div>
        <div className="mt-6 flex flex-col items-center gap-2">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-[#2e9e5b] text-2xl text-white" aria-hidden>
            ✆
          </span>
          <p className="text-sm font-bold">이정순 님께 전화하는 중…</p>
        </div>
      </Frame>
    </Phone>
  );
}

// 첫 화면 오른쪽: 잠금 화면에 온 안부 알림 (움직이지 않는 한 장). 알림에는 은행 이름을 넣지 않는다 (D31)
function LockMock() {
  return (
    <Phone dark>
      <p className="mt-6 text-center text-5xl font-medium">9:41</p>
      <p className="mt-1 text-center text-sm">1월 11일 월요일</p>
      <div className="mx-3 mt-8 flex gap-2.5 rounded-2xl bg-white/90 p-3 text-[13px] leading-snug text-ink">
        <BrandSymbol size={34} />
        <div>
          <p className="flex justify-between font-bold">
            통장안부 <span className="font-normal">지금</span>
          </p>
          <p>이정순 님, 안녕하세요.</p>
          <p>어제(1월 10일) 관리비가 잘 나갔나요?</p>
        </div>
      </div>
    </Phone>
  );
}

const FEATURES = [
  {
    who: "어르신",
    title: "알림이 오면 버튼 하나로 답해요",
    body: "돈이 나간 다음 날, 세 줄 안부가 와요. 나갔어요 · 아직 안 나갔어요 · 모르겠어요 중 하나만 누르시면 돼요.",
    mock: <ElderMock />,
  },
  {
    who: "발신인 (복지기관 담당자·보호자)",
    title: "챙길 줄만, 할 일과 함께 보여요",
    body: "답이 없거나 '모르겠어요'라고 하신 줄만 '지금 할 일'에 올라와요. 무엇을 하면 되는지 한 줄로 적혀 있어요.",
    mock: <SenderMock />,
  },
  {
    who: "지정인 (어르신이 정해 두신 분)",
    title: "확인이 안 되면 안부 전화를 부탁드려요",
    body: "발신인 휴대폰에서 문자가 가요. 앱을 깔지 않아도 되고, 전화 한 통이면 돼요.",
    mock: <GuardianMock />,
  },
];

export default function LandingPage() {
  return (
    <main className="flex flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
        <BrandMark size={30} />
        <Link
          href="/today"
          className="inline-flex min-h-11 items-center rounded-[10px] border border-ink px-4 text-sm"
        >
          로그인
        </Link>
      </header>

      <section className="bg-primary-soft">
        <div className="mx-auto grid w-full max-w-5xl items-end gap-10 px-6 pt-12 md:grid-cols-[1.1fr_0.9fr] md:pt-20">
          <div className="flex flex-col gap-5 pb-12 md:pb-20">
            <p className="text-base font-bold text-primary-strong">복지기관 담당자와 보호자를 위한 안부 서비스</p>
            <h1 className="text-[34px] font-bold leading-tight md:text-5xl">
              자동이체 다음 날,
              <br />
              어르신께 &apos;잘 나갔나요?&apos;
              <br />
              여쭤 드려요
            </h1>
            <p className="max-w-[30em] text-lg leading-relaxed">
              매달 나가는 돈이 잘 나갔는지 어르신께 버튼 하나로 여쭙고, 확인이 안 되면 어르신이 정해 두신
              분께 안부 전화를 부탁드려요.
            </p>
            <Actions />
          </div>
          <div className="hidden md:block">
            <LockMock />
          </div>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-6 py-16 md:py-24">
        {FEATURES.map((f, i) => (
          <div key={f.who} className="grid items-center gap-8 md:grid-cols-2">
            <div className={`flex flex-col gap-3 ${i % 2 ? "md:order-2" : ""}`}>
              <p className="text-sm font-bold text-primary-strong">{f.who}</p>
              <h2 className="text-2xl font-bold leading-snug md:text-3xl">{f.title}</h2>
              <p className="max-w-[26em] text-lg leading-relaxed">{f.body}</p>
            </div>
            <div className="border-b-2 border-ink">{f.mock}</div>
          </div>
        ))}
      </section>

      <section className="bg-ink text-white">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-6 py-12">
          <h2 className="text-2xl font-bold leading-snug">돈이나 비밀번호는 절대 묻지 않아요</h2>
          <p className="max-w-[34em] text-lg leading-relaxed">
            금액과 계좌도 받지 않아요. 잘 나갔는지만 여쭙고, 어르신 답은 확인된 사실이 아니라
            &apos;어르신 말씀&apos;으로 보여 드려요.
          </p>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-6 py-16">
        <h2 className="text-2xl font-bold leading-snug md:text-3xl">어르신 곁에서 함께 챙겨 주세요</h2>
        <Actions />
      </section>

      <footer className="border-t border-line">
        <p className="mx-auto w-full max-w-5xl px-6 py-6 text-sm text-ink-sub">
          통장안부 · 화면 속 이름과 날짜는 예시예요.
        </p>
      </footer>
    </main>
  );
}
