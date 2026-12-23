import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";

// Each WebP is a contact sheet of 60 real camera angles (10 columns).
// Only load the current sheet when someone reaches for that miniature.
const frames = 60;
const columns = 10;
const size = 400;
const wrap = (value: number) => (value % frames + frames) % frames;

export function FestivalModel({ name, poster, spin }: { name: string; poster: string; spin: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; frame: number; moved: boolean } | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);

  function prepare() {
    if (image.current) return;
    const sheet = new Image();
    image.current = sheet;
    setLoaded("loading");
    sheet.src = spin;
    sheet.decode().then(() => setLoaded("ready"), () => {
      setLoaded("failed");
      setPlaying(false);
      image.current = null;
    });
  }

  useEffect(() => {
    if (loaded !== "ready" || !playing) return;
    let request: number;
    const start = performance.now();
    const initial = frame;
    function advance(now: number) {
      const progress = Math.min(1, Math.max(0, now - start) / 2550);
      setFrame(wrap(initial + Math.round(frames * progress)));
      if (progress < 1) request = requestAnimationFrame(advance);
      else setPlaying(false);
    }
    request = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(request);
    // Capture the starting angle once per playback, not once per frame.
  }, [loaded, playing]);

  useEffect(() => {
    if (!frame || loaded !== "ready" || !image.current) return;
    const context = canvas.current?.getContext("2d");
    context?.clearRect(0, 0, size, size);
    context?.drawImage(image.current, frame % columns * size, Math.floor(frame / columns) * size,
      size, size, 0, 0, size, size);
  }, [frame, loaded]);

  function move(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) < 4 && !start.moved) return;
    start.moved = true;
    setPlaying(false);
    setFrame(wrap(start.frame + Math.round(dx * frames / event.currentTarget.clientWidth)));
  }

  const drawing = loaded === "ready" && frame !== 0;
  const hint = loaded === "failed" ? "다시 시도" : playing ? "일시 정지" : "360°";
  return <button className="festival-model" type="button"
    aria-label={name + (playing ? " 회전 멈추기" : " 돌려 보기")}
    title="누르거나 좌우로 끌어 돌려 보기 · 방향키로 각도 조절"
    onPointerEnter={event => { if (event.pointerType === "mouse") prepare(); }}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      prepare();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, frame, moved: false };
    }}
    onPointerMove={move}
    onPointerCancel={() => { drag.current = null; }}
    onClick={event => {
      const moved = drag.current?.moved;
      drag.current = null;
      if (event.detail && moved) return;
      prepare();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setFrame(value => wrap(value + 10));
      } else setPlaying(!playing);
    }}
    onKeyDown={event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      event.stopPropagation();
      prepare();
      setPlaying(false);
      setFrame(value => wrap(value + (event.key === "ArrowRight" ? 1 : -1)));
    }}>
    <img src={poster} alt="" width="768" height="768" draggable="false" hidden={drawing} />
    <canvas ref={canvas} hidden={!drawing} width={size} height={size} />
    <span className="festival-turn" aria-hidden="true">
      <svg viewBox="0 0 28 16" width="27" height="16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 12C-4 10 1 3 14 3s18 7 4 9m3-4-4 4 5 2"/>
      </svg>
      {loaded === "loading" ? "···" : hint}
    </span>
  </button>;
}
