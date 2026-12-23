// On the 640-unit dial, a 292-unit radius and 21° gap give 48.2px centre
// spacing even at a 290px width. Both layouts keep a 40px touch target.
export const compactDial = { radius: 292, gap: 21 };
export const wideDial = { radius: 273, gap: 20 };

// Aim for no more than half a month between an icon and its exact day tick.
const maxShift = 16;
const epsilon = 1e-8;

export function arrangeDial(angles: number[], monthCentres: number[], gap = 23): (number | null)[] {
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
