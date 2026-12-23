// On the 640-unit dial, a 292-unit radius and 21° gap give 48.2px centre
// spacing even at a 290px width. Both layouts keep a 40px touch target.
export const compactDial = { radius: 292, gap: 21, outer: 299, inner: 192, scale: .61 };
export const wideDial = { radius: 273, gap: 20, outer: 296, inner: 200, scale: .67 };
// At 290px both the radial separation and the inner chord are at least 48px.
// At 352px the two tracks still leave 52px between their centres.
const innerGap = 32.5;

// Aim for no more than half a month between an icon and its exact day tick.
const maxShift = 16;
const epsilon = 1e-8;

function pack(angles: number[], gap: number) {
  // Pack from both directions, wrapping at New Year. Taking the midpoint
  // preserves the gap and shares the displacement between neighbours.
  const n = angles.length;
  const at = (i: number) => angles[(i + n) % n] + 360 * Math.floor(i / n);
  if (n * gap <= 360) {
    const positions = angles.map((angle, i) => {
      let low = angle;
      let high = angle;
      for (let j = 1; j < n; j++) {
        low = Math.max(low, at(i - j) + j * gap);
        high = Math.min(high, at(i + j) - j * gap);
      }
      return (low + high) / 2;
    });
    if (positions.every((a, i) => Math.abs(a - angles[i]) <= maxShift + epsilon)) return positions;
  }
  return null;
}

export function arrangeDial(angles: number[], monthCentres: number[], gap = 23): (number | null)[] {
  const positions = pack(angles, gap);
  if (positions) return positions;
  // In a crowded year, retain one marker per occupied month. Choose the
  // closest event to the month centre to keep its connector as short as possible.
  // Other events stay in date order below the dial. Day ticks never move.
  const closest = new Map<number, number>();
  monthCentres.forEach((centre, i) => {
    const prev = closest.get(centre);
    if (prev === undefined || Math.abs(angles[i] - centre) < Math.abs(angles[prev] - centre)) {
      closest.set(centre, i);
    }
  });
  return monthCentres.map((centre, i) => closest.get(centre) === i ? centre : null);
}

export function layoutDial(angles: number[], monthCentres: number[]) {
  const single = arrangeDial(angles, monthCentres, compactDial.gap);
  if (!single.includes(null)) {
    const wide = arrangeDial(angles, monthCentres, wideDial.gap);
    return single.map((slot, i) => ({ slot, wideSlot: wide[i], inner: false }));
  }

  // Assign dates to the first available track, then centre each cluster
  // around its true dates. Index by event, since several can share one day.
  const outer: number[] = [], inner: number[] = [];
  let nextOuter = 0, nextInner = 0;
  const markers = angles.map(angle => {
    if (nextOuter <= Math.max(angle, nextInner)) {
      nextOuter = Math.max(angle, nextOuter) + compactDial.gap;
      return { inner: false, index: outer.push(angle) - 1 };
    }
    nextInner = Math.max(angle, nextInner) + innerGap;
    return { inner: true, index: inner.push(angle) - 1 };
  });
  const outside = pack(outer, compactDial.gap);
  const inside = pack(inner, innerGap);
  if (!outside || !inside) return single.map(slot => ({ slot, wideSlot: slot, inner: false }));
  return markers.map(({ inner, index }) => {
    const slot = (inner ? inside : outside)[index];
    return { slot, wideSlot: slot, inner };
  });
}
