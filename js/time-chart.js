'use strict';

const lineColors = [
  '#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2',
  '#db2777', '#65a30d', '#ea580c', '#4f46e5', '#0f766e', '#b91c1c',
  '#a16207', '#9333ea', '#0369a1', '#be185d', '#15803d', '#64748b',
  '#102e43'
];
const lineNames = [...SHORT, 'R(t)'];
const cv = document.getElementById('chart');

function legend() {
  $('legend').innerHTML = lineNames.map((name, i) =>
    `<button aria-pressed="${state.lines.has(i)}" title="${LABELS[i] || 'Надёжность'}"
      style="--color:${lineColors[i]}">${name}</button>`
  ).join('');
  $('legend').querySelectorAll('button').forEach((button, i) => {
    button.onclick = () => {
      if (state.lines.has(i)) state.lines.delete(i);
      else state.lines.add(i);
      button.setAttribute('aria-pressed', state.lines.has(i));
      chart();
    };
  });
}

function spreadLabels(items, top, bottom, gap) {
  items.sort((a, b) => a.y - b.y);
  let min = top;
  for (const item of items) {
    item.labelY = Math.max(min, item.y);
    min = item.labelY + gap;
  }
  let max = bottom;
  for (let i = items.length - 1; i >= 0; i--) {
    items[i].labelY = Math.min(max, items[i].labelY);
    max = items[i].labelY - gap;
  }
  return items;
}

function plotBounds() {
  const narrow = cv.clientWidth < 540;
  return { narrow, left: narrow ? 38 : 65, right: cv.clientWidth - (narrow ? 46 : 62),
    top: 20, bottom: cv.clientHeight - 55 };
}

function chart(hover) {
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !model) return;
  const scale = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * scale) || cv.height !== Math.round(h * scale)) {
    cv.width = Math.round(w * scale);
    cv.height = Math.round(h * scale);
  }
  const c = cv.getContext('2d');
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, w, h);
  const { narrow, left, right, top, bottom } = plotBounds();
  const x = fraction => left + (right - left) * fraction;
  const y = value => bottom - (bottom - top) * value;
  const value = (i, t) => i === N ? scores[t] : model.series[t][i];

  function line(x1, y1, x2, y2, stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }

  c.font = (narrow ? 12 : 15) + 'px Segoe UI';
  c.textBaseline = 'middle';
  c.fillStyle = '#64748b';
  c.setLineDash([3, 3]);
  for (let k = 0; k <= 10; k++) {
    const fraction = k / 10;
    line(left, y(fraction), right, y(fraction), '#dce6f3');
    line(x(fraction), top, x(fraction), bottom, '#dce6f3');
    c.textAlign = 'right';
    c.fillText(fraction.toFixed(1), left - 7, y(fraction));
    c.textAlign = 'center';
    if (!narrow || k % 2 === 0) c.fillText(fraction.toFixed(1), x(fraction), bottom + 14);
  }
  c.setLineDash([]);
  line(left, top, left, bottom, '#94a3b8');
  line(left, bottom, right, bottom, '#94a3b8');
  c.fillText('Время t / T', x(0.5), h - 12);
  if (!narrow) {
    c.save();
    c.translate(12, y(0.5));
    c.rotate(-Math.PI / 2);
    c.fillText('Значение показателей V', 0, 0);
    c.restore();
  }

  const labels = [];
  for (const i of state.lines) {
    c.beginPath();
    c.strokeStyle = lineColors[i];
    c.lineWidth = i === N ? 2.8 : 1.65;
    c.lineJoin = 'round';
    for (let t = 0; t <= state.end; t++) c.lineTo(x(t / state.end), y(value(i, t)));
    c.stroke();
    labels.push({i, y: y(value(i, state.end))});
  }
  c.font = narrow ? '600 12px Segoe UI' : '600 15px Segoe UI';
  c.textAlign = 'left';
  const offset = narrow ? 11 : 19;
  for (const item of spreadLabels(labels, top, bottom, narrow ? 15 : 18)) {
    const stroke = lineColors[item.i];
    if (Math.abs(item.labelY - item.y) > 3) {
      line(right, item.y, right + offset - 3, item.labelY, stroke + '99');
    }
    c.fillStyle = stroke;
    c.fillText(lineNames[item.i], right + offset, item.labelY);
  }

  const t = hover ?? state.t;
  const px = x(t / state.end);
  if (hover !== undefined || (t > 0 && t < state.end)) {
    line(px, top, px, bottom, '#64748b99');
  }
  if (hover === undefined) return;
  const rows = [`t = ${t}   R = ${scores[t].toFixed(4)}`];
  for (const i of state.lines) {
    if (i !== N) rows.push(lineNames[i] + '   ' + value(i, t).toFixed(3));
  }
  const boxX = clamp(px > w / 2 ? px - 155 : px + 8, 0, w - 147);
  c.fillStyle = '#102e43ed';
  c.fillRect(boxX, top, 147, rows.length * 17 + 10);
  c.font = '13px Segoe UI';
  c.fillStyle = '#fff';
  rows.forEach((s, i) => c.fillText(s, boxX + 9, top + 13 + i * 17));
}

function pointer(e) {
  const { left, right } = plotBounds();
  return clamp(Math.round((e.offsetX - left) * state.end / (right - left)), 0, state.end);
}

cv.onmousemove = e => chart(pointer(e));
cv.onmouseleave = () => chart();
cv.onclick = e => { stop(); selectTime(pointer(e)); };
new ResizeObserver(() => chart()).observe(cv);
