export type QuizSpot = { id: string; x: number; y: number; small: boolean };
type Size = { width: number; height: number };
type Point = { x: number; y: number };

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// 좁은 화면에서도 인접한 원이 서로의 클릭 영역을 가리지 않게 한다.
export function positionSpots(spots: QuizSpot[], size: Size) {
  const pins: (QuizSpot & { cx: number; cy: number })[] = [];
  const large = spots.filter(spot => !spot.small);
  for (const spot of spots.filter(spot => spot.small)) {
    let center = { x: spot.x, y: spot.y };
    let best = Infinity;
    for (let radius = 0; radius <= 72 && best > radius; radius += 6) {
      const count = radius ? 16 : 1;
      for (let i = 0; i < count; i++) {
        const a = 2 * Math.PI * i / count;
        const p = {
          x: clamp(spot.x + radius * Math.cos(a), 13, size.width - 13),
          y: clamp(spot.y + radius * Math.sin(a), 13, size.height - 14),
        };
        const occupied = pins.some(pin => distance(p, pin) < 25);
        const crowded = large.some(other => distance(p, other) < 16);
        const cost = distance(p, spot) + (occupied ? 200 : 0) + (crowded ? 40 : 0);
        if (cost < best) { center = p; best = cost; }
      }
    }
    pins.push({ ...spot, ...center, cx: spot.x, cy: spot.y });
  }
  return pins;
}

// 가장 낮은 지도(248px)에서도 22px 높이의 이름표 10개를 서로 다른 줄에 놓을 수 있다.
export function positionLabels(spots: QuizSpot[], names: ReadonlyMap<string, string>, size: Size) {
  const labels: (QuizSpot & { cx: number; cy: number; width: number })[] = [];
  const rows = Math.floor((size.height - 31) / 24) + 1;
  for (const spot of spots) {
    const name = names.get(spot.id) ?? "";
    const width = Math.min(size.width - 10, 34 + name.length * 12);
    const inset = width / 2 + 5;
    let best = Infinity;
    let center = { x: spot.x, y: spot.y };
    for (let row = 0; row < rows; row++) {
      const y = 13 + row * 24;
      const others = labels.filter(label => label.y === y);
      const xs = [clamp(spot.x, inset, size.width - inset)];
      for (const other of others) {
        const gap = (other.width + width) / 2 + 4;
        xs.push(other.x - gap, other.x + gap);
      }
      for (const x of xs) {
        if (x < inset || x > size.width - inset) continue;
        if (others.some(other => Math.abs(other.x - x) < (other.width + width) / 2 + 3)) continue;
        const hidesPoint = spots.some(p => Math.abs(p.x - x) < width / 2 + 3 && Math.abs(p.y - y) < 16);
        const cost = distance(spot, { x, y }) + (hidesPoint ? 60 : 0);
        if (cost < best) { best = cost; center = { x, y }; }
      }
    }
    labels.push({ ...spot, cx: spot.x, cy: spot.y, ...center, width });
  }
  return labels;
}
