/** Rectangle square at the baseline (left), rounded at the data end (right). */
export function roundedEnd(x: number, y: number, w: number, h: number, r: number): string {
  if (w <= 0) return '';
  const rr = Math.min(r, w, h / 2);
  return `M${x},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h - rr}Q${x + w},${y + h} ${x + w - rr},${y + h}H${x}Z`;
}
