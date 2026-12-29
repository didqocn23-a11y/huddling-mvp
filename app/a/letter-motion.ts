// 편지 여는 움직임(우편함에서 빼서 편다)과 닫는 움직임(접어서 넣는다). 12/28 사용자가 고른 '천천히'.
// 바뀌기 전 화면, 봉투, 접힌 종이를 겹쳐 두고 transform과 opacity만 움직인다. 화면은 이미 바뀐 뒤라
// 움직임이 끊겨도 답하는 데 지장이 없다. '움직임 줄이기' 설정이면 바로 바뀐다.

const SLOW = 1.6;
const OPEN_MS = 760 * SLOW;
const CLOSE_MS = 680 * SLOW;
// 우편함이 안 보이는 곳(돈 나가는 날 목록)에서 열면 봉투 없이 종이만 펴진다
const OPEN_SHORT = 0.62;

type Rect = { x: number; y: number; w: number; h: number };

export type Snapshot = {
  old: HTMLElement;
  top: number;
  box: Rect | null;
  sheet: Rect | null;
  paper: HTMLElement | null;
  many: boolean;
};

export type Envelope = {
  tone: string; // el-green / el-blue
  image: string;
  from: string;
  title: string;
  titleFit: string;
  sub: string;
};

export function motionOff() {
  return (
    typeof Element.prototype.animate !== "function" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function rectIn(root: HTMLElement, el: Element): Rect {
  const r = el.getBoundingClientRect();
  const o = root.getBoundingClientRect();
  return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
}

const CURRENT_SHEET = ".el-slide[data-cur] .el-sheet";
const ENVELOPE_PARTS = ".el-box > .el-env, .el-box > .el-from, .el-box > .el-to";

function div(className: string, ...children: Node[]) {
  const d = document.createElement("div");
  d.className = className;
  d.append(...children);
  return d;
}

// 화면을 바꾸기 바로 전에 부른다. hidePaper: 우편함에서 봉투를 빼면 원래 자리의 봉투는 지운다
export function takeSnapshot(root: HTMLElement, host: HTMLElement): Snapshot | null {
  if (motionOff()) return null;
  const page = div("");
  page.style.cssText = "display:flex;flex-direction:column";
  for (const child of [...root.children]) if (child !== host) page.append(child.cloneNode(true));
  for (const part of page.querySelectorAll(ENVELOPE_PARTS)) part.remove();
  const box = root.querySelector(".el-box");
  const sheet = root.querySelector<HTMLElement>(CURRENT_SHEET);
  return {
    old: div("el-fx-old", page),
    top: root.getBoundingClientRect().top,
    box: box && rectIn(root, box),
    sheet: sheet && rectIn(root, sheet),
    paper: sheet && (sheet.cloneNode(true) as HTMLElement),
    many: !!root.querySelector(".el-car[data-many]"),
  };
}

function envelopeBox(e: Envelope) {
  const img = document.createElement("img");
  img.className = "el-env";
  img.src = e.image;
  img.alt = "";
  const from = document.createElement("span");
  from.className = "el-from";
  from.textContent = e.from;
  const to = document.createElement("span");
  to.className = "el-to";
  to.style.setProperty("--fit", e.titleFit);
  const small = document.createElement("small");
  small.textContent = e.sub;
  to.append(e.title, small);
  return div(`el-box ${e.tone}`, img, from, to);
}

// 화면이 바뀐 바로 뒤(그려지기 전)에 부른다. 끝나거나 멈출 때 부를 함수와 누름을 막을 시간을 돌려준다.
// stay: 닫은 편지가 우편함에 그대로 남는가 (아직 답할 것이 있음)
export function playMotion(
  root: HTMLElement,
  host: HTMLElement,
  snap: Snapshot,
  mode: "open" | "close",
  envelope: Envelope,
  stay = false,
): { stop: () => void; lockMs: number } | null {
  const opening = mode === "open";
  const real = opening ? root.querySelector<HTMLElement>(CURRENT_SHEET) : null;
  const homeBox = opening ? null : root.querySelector(".el-box");
  const paper = opening ? real : snap.paper;
  const dy = snap.top - root.getBoundingClientRect().top;
  const from = opening ? snap.box : homeBox && rectIn(root, homeBox);
  const at = opening ? real && rectIn(root, real) : snap.sheet;
  if (!paper || !at || (!opening && !from)) return null;
  const B = from && { ...from, y: from.y + (opening ? dy : 0) };
  const P = { ...at, y: at.y + (opening ? 0 : dy) };
  const total = opening ? (B ? OPEN_MS : OPEN_MS * OPEN_SHORT) : CLOSE_MS;
  const half = P.h / 2;

  snap.old.style.transform = `translateY(${dy}px)`;
  const stage = div("el-fx", snap.old);
  stage.setAttribute("aria-hidden", "true");
  stage.inert = true;

  const name = document.createElement("b");
  name.textContent = envelope.title;
  const up = div("el-fx-up", paper.cloneNode(true));
  const low = div(
    "el-fx-low",
    div("el-fx-front", paper.cloneNode(true)),
    div("el-fx-back", name),
  );
  const folded = div(`el-fx-paper ${envelope.tone}`, up, low);
  const many = opening ? !!root.querySelector(".el-car[data-many]") : snap.many;
  folded.style.cssText =
    `left:${P.x}px;top:${P.y}px;width:${P.w}px;height:${P.h}px;` +
    `--half:${half}px;--full:${P.h}px;--side:${many ? 0 : 3}px`;

  let env: HTMLElement | null = null;
  if (B) {
    env = envelopeBox(envelope);
    const holder = div("el-fx-env", env);
    holder.style.cssText = `left:${B.x}px;top:${B.y}px;width:${B.w}px;height:${B.h}px`;
    stage.append(holder);
    // 접힌 종이 뒷면의 이름을 봉투의 이름과 같은 크기·자리로
    const k = (B.w * 0.727) / P.w;
    name.style.cssText = `font-size:${(B.w * 0.067) / k}px;left:${(B.w * 0.085) / k}px;top:${half / 2}px`;
  }
  stage.append(folded);
  if (!opening) stage.classList.add("el-fx-blank"); // 글은 바로 감춘다
  host.replaceChildren(stage);

  const run = (
    el: Element | null,
    frames: Keyframe[],
    start: number,
    end: number,
    easing = "linear",
  ) =>
    el?.animate(frames, {
      delay: start * total,
      duration: (end - start) * total,
      easing,
      fill: "both",
    });
  const lift = B ? B.h * 0.24 : 0;
  // 봉투 속에 접혀 있는 자리와 크기
  const inEnvelope = B
    ? `translate(${B.x + B.w * 0.4845 - (P.x + P.w / 2)}px,${B.y + B.h * 0.339 - lift - (P.y + half)}px) scale(${(B.w * 0.727) / P.w})`
    : "translateY(28px)";
  const fadeIn = [{ opacity: 0 }, { opacity: 1 }];
  const fadeOut = [{ opacity: 1 }, { opacity: 0 }];
  const hidden: Element[] = [];
  const hide = (el: Element) => {
    el.classList.add("el-fx-hide");
    hidden.push(el);
  };
  const lockMs = Math.max(opening ? 800 : 560, total + (opening ? 250 : 80));

  if (opening) {
    hide(real!);
    const z = (x: number) => (B ? x : Math.max(0, (x - 0.42) / 0.58));
    run(env, [{ transform: "none" }, { transform: `translateY(${-lift}px)` }], 0, 0.4, "cubic-bezier(.5,.05,.25,1)");
    env?.animate(fadeOut, { delay: 0.36 * total, duration: 0.12 * total, fill: "forwards" });
    run(snap.old, fadeOut, z(0.26), z(0.5));
    run(folded, fadeIn, z(0.32), z(0.42));
    run(folded, [{ transform: inEnvelope }, { transform: "none" }], z(0.34), z(0.7), "cubic-bezier(.35,0,.15,1)");
    run(low, [{ transform: "rotateX(180deg)" }, { transform: "rotateX(0)" }], z(0.5), 1, "cubic-bezier(.3,.3,.2,1)");
    run(up, fadeIn, z(0.5), z(0.52));
    for (const el of root.querySelectorAll(
      ":scope > .el-top, :scope > .el-answers, :scope > .el-foot, .el-slide:not([data-cur])",
    )) {
      el.animate(fadeIn, {
        delay: z(0.62) * total,
        duration: lockMs - z(0.62) * total,
        easing: "ease-in-out",
        fill: "backwards",
      });
    }
  } else {
    if (stay) root.querySelectorAll(ENVELOPE_PARTS).forEach(hide);
    root
      .querySelector(":scope > .el-title")
      ?.animate(fadeIn, { delay: 0.7 * total, duration: 0.3 * total, fill: "backwards" });
    snap.old
      .querySelectorAll<HTMLElement>(CURRENT_SHEET)
      .forEach((el) => (el.style.opacity = "0"));
    run(snap.old.firstElementChild, fadeOut, 0, 0.18);
    run(snap.old, fadeOut, 0.16, 0.4);
    run(low, [{ transform: "rotateX(0)" }, { transform: "rotateX(180deg)" }], 0, 0.4, "cubic-bezier(.45,0,.35,1)");
    run(up, fadeOut, 0.38, 0.4);
    run(folded, [{ transform: "none" }, { transform: inEnvelope }], 0.3, 0.64, "cubic-bezier(.4,0,.2,1)");
    folded.animate(fadeOut, { delay: 0.56 * total, duration: 0.1 * total, fill: "forwards" });
    run(env, fadeIn, 0.52, 0.6);
    run(
      env,
      [
        { transform: `translateY(${-lift}px)` },
        { transform: stay ? "none" : `translateY(${B!.h * 0.42}px)` },
      ],
      0.62,
      1,
      "cubic-bezier(.4,0,.25,1)",
    );
  }

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    stage.remove();
    hidden.forEach((el) => el.classList.remove("el-fx-hide"));
  };
  const timer = setTimeout(stop, total);
  return { stop, lockMs };
}
