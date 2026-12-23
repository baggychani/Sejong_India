type Props = {
  status: "correct" | "wrong";
  size: number;
  x?: number;
  y?: number;
};

// 두 도형의 중심선은 가로·세로 모두 3~13, 선 끝까지 포함한 크기는 12×12다.
export function QuizMark({ status, size, x, y }: Props) {
  return (
    <svg className="quiz-mark" aria-hidden="true" viewBox="0 0 16 16"
      width={size} height={size} x={x} y={y}
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      {status === "correct" ? <circle cx="8" cy="8" r="5" /> : <path d="M3 3 13 13M13 3 3 13" />}
    </svg>
  );
}
