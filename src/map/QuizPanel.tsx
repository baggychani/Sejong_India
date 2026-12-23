import { useEffect, useRef } from "react";
import { missedQuestions, type QuizRun } from "./quiz";
import type { QuizMapState } from "./MapView";
import { Icon } from "../site/Icon";
import quizIcon from "../assets/quiz.webp";

const isRight = (run: QuizRun, index: number) => run.picks[index] === run.questions[index].id;

export function quizMapState(run: QuizRun, names: ReadonlyMap<string, string>, onPick: (id: string) => void): QuizMapState {
  const question = run.questions[run.index];
  const picked = run.picks[run.index];
  const marks: QuizMapState["marks"] = {};
  if (!question) {
    run.questions.forEach((item, i) => { marks[item.id] = isRight(run, i) ? "correct" : "wrong"; });
  } else if (picked) {
    marks[question.id] = "correct";
    if (picked !== question.id) marks[picked] = "wrong";
  }
  return {
    askedId: !picked && question?.kind === "name" ? question.id : null,
    pickable: !picked && question?.kind === "locate",
    names, marks, onPick,
  };
}

type Props = {
  run: QuizRun;
  names: ReadonlyMap<string, string>;
  onPick: (id: string) => void;
  onNext: () => void;
  onRestart: () => void;
  onRetry: () => void;
  onClose: () => void;
  onOpenPlace: (id: string) => void;
};

function QuizResult({ run, names, onRestart, onRetry, onOpenPlace }: Props) {
  const missed = missedQuestions(run);
  const total = run.questions.length;
  return <div className="quiz-result">
    <h1 className="quiz-prompt" tabIndex={-1}>퀴즈 결과</h1>
    <p className="quiz-score"><span>정답</span> {total - missed.length} <span>/ {total}</span></p>
    <div className="quiz-actions">
      {missed.length > 0 && <button type="button" className="quiz-retry" onClick={onRetry}>틀린 {missed.length}문제 다시 풀기</button>}
      <button type="button" className="quiz-next" onClick={onRestart}>새 퀴즈 풀기</button>
    </div>
    {missed.length === 0 ? <p className="quiz-perfect">모두 맞혔어요!</p> : <>
      <h2>틀린 문제</h2>
      <ul className="quiz-missed">
        {run.questions.map((item, i) => isRight(run, i) ? null : <li key={item.id}>
          <button type="button" onClick={() => onOpenPlace(item.id)}>
            <span className="quiz-index">{i + 1}</span>
            <span>{names.get(item.id)}<small>내 답　{names.get(run.picks[i])}</small></span>
            <Icon name="arrow" />
          </button>
        </li>)}
      </ul>
    </>}
  </div>;
}

export function QuizPanel(props: Props) {
  const { run, names, onPick, onNext, onClose } = props;
  const total = run.questions.length;
  const question = run.questions[run.index];
  const picked = run.picks[run.index];
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // 다음 문제의 지도가 화면 밖으로 밀리지 않게 한다.
    const current = panel.current;
    if (!current || !current.parentElement) return;
    current.parentElement.scrollTop = 0;
    const page = current.closest(".map-page");
    if (page && window.scrollY && window.matchMedia("(max-width: 800px)").matches) {
      page.scrollIntoView({ block: "start" });
    }
    const focus = question?.kind === "locate"
      ? page?.querySelector<SVGSVGElement>("svg.is-pickable")
      : null;
    (focus ?? current.querySelector<HTMLElement>("h1"))?.focus({ preventScroll: true });
  }, [question, run.questions]);

  return <div className="quiz" ref={panel}>
    <header className="quiz-head">
      <span className="quiz-count">{Math.min(run.index + 1, total)} / {total}</span>
      <ol className="quiz-steps" aria-label="문제별 진행 상황">
        {run.questions.map((item, i) => {
          const status = run.picks[i] ? isRight(run, i) ? "correct" : "wrong" : i === run.index ? "current" : "pending";
          const label = { correct: "정답", wrong: "오답", current: "현재 문제", pending: "풀기 전" }[status];
          return <li key={item.id} className={`is-${status}`} aria-label={`${i + 1}번 ${label}`}
            aria-current={i === run.index ? "step" : undefined}>
            {status === "correct" ? "○" : status === "wrong" ? "×" : ""}
          </li>;
        })}
      </ol>
      <button type="button" className="quiz-close" aria-label="퀴즈 끝내기" onClick={onClose}>×</button>
    </header>
    {!question ? <QuizResult {...props} /> : <>
      <h1 id="quiz-prompt" className="quiz-prompt" tabIndex={-1} aria-live="polite" aria-atomic="true" key={question.id}>
        <img src={quizIcon} width="32" height="32" alt="" />
        <span>{question.kind === "name" ? "표시된 지역의 이름은 무엇인가요?" :
          <><em>{names.get(question.id)}</em>의 위치를 찾아보세요.</>}</span>
      </h1>
      {question.kind === "name" ? <div className="quiz-choices">
        {question.choices.map((id, i) => {
          const status = !picked ? "" : id === question.id ? "correct" : id === picked ? "wrong" : "";
          return <button type="button" key={id} disabled={Boolean(picked)} onClick={() => onPick(id)}
            aria-keyshortcuts={String(i + 1)} className={status ? `is-${status}` : undefined}>
            <span className="quiz-index" aria-hidden="true">{status ? status === "correct" ? "○" : "×" : i + 1}</span>
            <span>{names.get(id)}</span>
          </button>;
        })}
      </div> : !picked && <p className="quiz-hint">지도에서 지역을 눌러 주세요. 작은 지역은 원으로 표시했어요.</p>}
      <div className="quiz-confirm">
        <div role="status" aria-atomic="true">
          {picked && <span className="quiz-feedback is-correct">○ 정답　{names.get(question.id)}</span>}
          {picked && picked !== question.id &&
            <span className="quiz-feedback is-wrong">× 내 답　{names.get(picked)}</span>}
        </div>
        {picked && <button type="button" className="quiz-next" autoFocus onClick={onNext}>
          {run.index === total - 1 ? "결과 보기" : "다음"} <Icon name="arrow" />
        </button>}
      </div>
    </>}
  </div>;
}
