// the highest value is drawn 42 down, so a label of two lines fits above a price at its highest (review, 2026-12-04)
const W = 340, H = 226, TOP = 42, BOT = 30, X0 = 8, XT = 326, BASE = H - BOT + 6;
export const CHART = { W, H, TOP };
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t) => 1 - Math.pow(1 - t, 4);
const f1 = (n) => n.toFixed(1);

function smooth(pts) {
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    // Keep both control points within the observations, including short segments at the record.
    const dx = (p2[0] - p1[0]) / 3;
    const clamp = (v) => Math.max(Math.min(p1[1], p2[1]), Math.min(Math.max(p1[1], p2[1]), v));
    d += ` C${f1(p1[0] + dx)},${f1(clamp(p1[1] + (p2[1] - p0[1]) / 6))} ${f1(p2[0] - dx)},${f1(clamp(p2[1] - (p3[1] - p1[1]) / 6))} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d;
}
const LABEL_W = 76; // the widest "Today" label with its value, and the gap to the dot
/**
 * Whether today's label sits above its dot. `lineYs` are the heights of the line where the label would be, `ty`
 * the dot's. The side the line crosses less wins. With nothing to choose, it is the side the last step did not
 * come from (OL5). The label always stays inside the drawing.
 */
export function labelAbove(lineYs, ty, fromBelow) {
  if (ty + 42 > H - 4) return true;
  if (ty < 40) return false;
  const crossing = (lo, hi) => lineYs.filter((y) => y >= lo && y <= hi).length;
  const above = crossing(ty - 46, ty - 2), below = crossing(ty + 2, ty + 46);
  return above === below ? fromBelow : above < below;
}
const put = (el, attrs) => Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, typeof v === 'number' ? f1(v) : v));

/**
 * The last five years of monthly closes and today's price, on a linear scale, with the record high marked (design 7.1).
 * `record` is { x, value } with x in months from the first point (a daily record sits between months), or null when
 * the record is older than the chart. No forecasts on this chart. Word labels and values sit on separate lines, so
 * Arabic and digits never mix in one SVG text.
 */
export function drawHistory(svg, { past, today, record, words, values }, animate) {
  const series = past.concat(today);
  const step = (XT - X0) / Math.max(series.length - 1, 1); // one point alone must not divide by zero
  const all = series.concat(record ? [record.value] : []);
  const lo = Math.min(...all) * 0.94, hi = Math.max(...all) * 1.05;
  const Y = (v) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOT);
  const q = (sel) => svg.querySelector(sel);

  // A daily high can fall between the monthly samples. Draw through it so that its
  // marker sits on the line. The curve stays within the observed price range.
  const points = series.map((v, i) => [X0 + i * step, Y(v)]);
  if (record && record.x >= 0 && record.x < past.length) {
    const peak = [X0 + record.x * step, Y(record.value)];
    points.splice(Math.ceil(record.x), Number.isInteger(record.x) ? 1 : 0, peak);
  }
  const line = smooth(points);
  q('.f-past').setAttribute('d', line);
  // a soft tint under the line down to a floor, so the rise and the fall read as a shape
  q('.f-area')?.setAttribute('d', `${line} L${f1(X0 + (series.length - 1) * step)},${BASE} L${X0},${BASE} Z`);
  const base = q('.f-base');
  if (base) put(base, { x1: 0, x2: W, y1: BASE, y2: BASE });

  const rec = [q('.f-rec'), q('.f-rec-w'), q('.f-rec-v')];
  rec.forEach((n) => { n.style.display = record ? '' : 'none'; });
  if (record) {
    const x = X0 + record.x * step, y = Y(record.value);
    put(rec[0], { cx: x, cy: y });
    put(rec[1], { x: x - 10, y: y - 4 });
    put(rec[2], { x: x - 10, y: y + 12 });
    rec[1].textContent = words.record;
    rec[2].textContent = values.record;
  }

  // today's label goes on the side the line leaves free. Judging by the last step alone put it on the line when
  // the price ticked up after a long fall (owner's screenshot, 2026-12-04): the months under the label count
  const ty = Y(today), fromBelow = Y(series[series.length - 2] ?? today) > ty;
  const under = points.slice(0, -1).filter(([x]) => x >= XT - LABEL_W).map(([, y]) => y);
  const above = labelAbove(under, ty, fromBelow);
  put(q('.f-now'), { cx: XT, cy: ty });
  put(q('.f-now-w'), { x: XT - 4, y: above ? ty - 28 : ty + 22 });
  put(q('.f-now-v'), { x: XT - 4, y: above ? ty - 11 : ty + 38 });
  q('.f-now-w').textContent = words.today;
  q('.f-now-v').textContent = values.today;
  const start = q('.f-l0');
  put(start, { x: X0, y: H - 6 });
  start.textContent = words.start;

  const clip = q('.f-clip');
  if (!animate || reduce()) return clip.setAttribute('width', W);
  const t0 = performance.now();
  clip.setAttribute('width', 0);
  const tick = (t) => {
    const k = Math.max(0, Math.min(1, (t - t0) / 1800));
    clip.setAttribute('width', f1(W * ease(k)));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
