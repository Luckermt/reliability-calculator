
'use strict';

const DRIVER_OPTIONS = [
  [], [0], [1], [0, 1], [2], [0, 2], [1, 2], [0, 1, 2]
];

function driverLabel(drivers) {
  const names = drivers.map(index => 'R' + toSub(index + 1));
  if (!names.length) return '0';
  return names.length === 1 ? names[0] : '(' + names.join('+') + ')';
}

function renderEquations() {
  const options = DRIVER_OPTIONS.map((drivers, index) =>
    `<option value="${index}">${driverLabel(drivers)}</option>`
  ).join('');
  $('masks').innerHTML = state.equations.map((groups, i) => {
    const selectors = groups.map(({ sign }) =>
      `<label>${sign > 0 ? 'Усиление' : 'Подавление'} <select>${options}</select></label>`
    ).join('');
    return `<div class="row"><strong>${LABELS[i]}</strong>${selectors}</div>`;
  }).join('');

  const groups = state.equations.flat();
  $('masks').querySelectorAll('select').forEach((select, index) => {
    const group = groups[index];
    select.value = DRIVER_OPTIONS.findIndex(option => option.join() === group.drivers.join());
    select.onchange = () => {
      group.drivers = DRIVER_OPTIONS[select.value].slice();
      showEquations();
      update();
    };
  });
  $('applied').onchange = showEquations;
  showEquations();
}

function formatEdge(edge, sign) {
  const { number, source, target } = edge;
  const mark = sign > 0 ? '<span class="plus">⁺¹</span>' : '<span class="minus">⁻¹</span>';
  const title = `${LABELS[source]} → ${LABELS[target]}`;
  return `<a class="fn" href="#fn${number}" title="${title}">f${toSub(number)}${mark}(${SHORT[source]})</a>`;
}

function formatTerm(group, variable, applied) {
  const { drivers, edges, sign } = group;
  if (!drivers.length) return '';
  const factors = edges.map(edge => formatEdge(edge, sign));
  factors.push(driverLabel(drivers));
  if (applied) {
    const distance = sign > 0 ? '1−' + variable : variable;
    factors.unshift('H(' + distance + ')');
  }
  return factors.join('·<wbr>');
}

function formatEquation(groups, index, applied) {
  const variable = SHORT[index];
  const [positive, negative] = groups.map(group => formatTerm(group, variable, applied));
  let rhs = positive;
  if (negative) {
    const bracket = groups[1].edges.length || applied;
    rhs += (positive ? ' − ' : '−') + (bracket ? '(' + negative + ')' : negative);
  }
  return `<div class="equation">
    <strong>${variable} — ${RAW_LABELS[index]}</strong>
    <div class="formula"><span>d${variable}/dt = </span>${rhs || '0'}</div>
  </div>`;
}


function fmtNumber(value) {
  const n = Number(value.toPrecision(4));
  if (n === 0) return '0';
  if (Math.abs(n) < 1e-4 || Math.abs(n) >= 1e5) {
    const [mantissa, exponent] = n.toExponential(3).split('e');
    return String(Number(mantissa)) + '·10<sup>' + String(Number(exponent)).replace('-', '−') + '</sup>';
  }
  return String(n);
}

function polyTerms(poly, variable) {
  const parts = [];
  const powers = [['a', 3], ['b', 2], ['c', 1], ['d', 0]];
  for (const [key, power] of powers) {
    const value = Number(poly[key]);
    if (!value) continue;
    const magnitude = Math.abs(value);
    const coefficient = magnitude === 1 && power > 0 ? '' : fmtNumber(magnitude);
    const symbol = power === 0 ? '' : variable + (power === 1 ? '' : `<sup>${power}</sup>`);
    const term = (coefficient + symbol) || '1';
    if (!parts.length) parts.push((value < 0 ? '−' : '') + term);
    else parts.push((value < 0 ? '−' : '+') + term);
  }
  return parts;
}

function polyExpression(poly, variable) {
  const terms = polyTerms(poly, variable);
  return terms.length ? terms.join('') : '0';
}

function polyFactor(poly, variable) {
  const terms = polyTerms(poly, variable);
  if (!terms.length) return '0';
  return terms.length > 1 ? '(' + terms.join('') + ')' : terms[0];
}

function driverExpression(drivers) {
  if (!drivers.length) return '';
  const parts = drivers.map(k => polyExpression(state.env[k], 'τ'));
  if (parts.length === 1) return '(' + parts[0] + ')';
  return '(' + parts.map(p => '(' + p + ')').join(' + ') + ')';
}

function particularTerm(group, variable, applied) {
  if (!group.drivers.length) return '';
  const factors = [];
  if (applied) factors.push(group.sign > 0 ? `H(1−${variable})` : `H(${variable})`);
  for (const edge of group.edges) {
    const title = `f${toSub(edge.number)} · ${LABELS[edge.source]} → ${LABELS[edge.target]}`;
    factors.push(`<a class="fn" href="#fn${edge.number}" title="${title}">${polyFactor(state.polys[edge.key], SHORT[edge.source])}</a>`);
  }
  factors.push(driverExpression(group.drivers));
  return factors.join('·<wbr>');
}

function particularRhs(groups, index, applied) {
  const variable = SHORT[index];
  const [positiveGroup, negativeGroup] = groups;
  const positive = particularTerm(positiveGroup, variable, applied);
  const negative = particularTerm(negativeGroup, variable, applied);
  let rhs = positive;
  if (negative) {
    const wrap = negativeGroup.edges.length || applied;
    rhs += (positive ? ' − ' : '−') + (wrap ? '(' + negative + ')' : negative);
  }
  return rhs || '0';
}

function systemRow(lhs, rhs) {
  return `<div class="sysrow"><span class="lhs">${lhs}</span><span class="rhs">${rhs}</span></div>`;
}

function systemBlock(rows) {
  return `<div class="system">
    <div class="sysbrace" aria-hidden="true">
      <svg viewBox="0 0 24 100" preserveAspectRatio="none">
        <path d="M22 2 C16 2 14 5 14 11 L14 42 C14 47 12 50 4 50 C12 50 14 53 14 58 L14 89 C14 95 16 98 22 98"
          fill="none" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linecap="round"/>
      </svg>
    </div>
    <div class="sysrows">${rows.join('')}</div>
  </div>`;
}

function generalSystemHtml(applied) {
  const hPos = applied ? 'H(1−Vᵢ)·' : '';
  const hNeg = applied ? 'H(Vᵢ)·' : '';
  return systemBlock([
    systemRow('dVᵢ/dt =',
      `${hPos}R⁺ᵢ·∏<sub>j∈In⁺(i)</sub> f<sub>ji</sub>(Vⱼ) − ${hNeg}R⁻ᵢ·∏<sub>j∈In⁻(i)</sub> f<sub>ji</sub>(Vⱼ),&nbsp; i = 1…${N}`),
    systemRow('In⁺(i), In⁻(i) =', '{j : A[j][i] = +1}, {j : A[j][i] = −1}'),
    systemRow('R⁺ᵢ, R⁻ᵢ =', 'Σ<sub>k∈D⁺ᵢ</sub> Rₖ(t),&nbsp; Σ<sub>k∈D⁻ᵢ</sub> Rₖ(t)'),
    systemRow('Rₖ(t) =', 'aₖt³ + bₖt² + cₖt + dₖ,&nbsp; k = 1, 2, 3'),
    systemRow('f<sub>ji</sub>(V) =', 'a<sub>ji</sub>V³ + b<sub>ji</sub>V² + c<sub>ji</sub>V + d<sub>ji</sub>'),
    systemRow('H(x) =', `x² / (x² + w²),&nbsp; w = ${SOFT_WIDTH}`),
    systemRow('R(t) =', 'Σᵢ αᵢ·Qᵢ(Vᵢ(t)),&nbsp; α = PageRank(A),&nbsp; Qᵢ(V) = V при i∉{3, 10, 11}, Qᵢ(V) = 1−V при i∈{3, 10, 11}')
  ]);
}

function particularSystemHtml(applied) {
  const rows = state.equations.map((groups, index) =>
    systemRow('dV' + toSub(index + 1) + '/dt =', particularRhs(groups, index, applied))
  );
  state.env.forEach((poly, k) => {
    rows.push(systemRow('R' + toSub(k + 1) + '(t) =', polyExpression(poly, 't')));
  });
  const alpha = state.A === DEFAULT_A ? RELIABILITY_WEIGHTS : pageRank(state.A);
  const reliability = alpha.map((weight, i) => {
    const bad = BAD_FACTORS.includes(i);
    const v = 'V' + toSub(i + 1);
    const q = bad ? `(1−${v})` : v;
    return `${fmtNumber(weight)}·${q}`;
  }).join(' +<wbr> ');
  rows.push(systemRow('R(t) =', reliability));
  return systemBlock(rows);
}

function showEquations() {
  const applied = $('applied').checked;
  $('formulaNote').textContent = applied
    ? `В расчёте H(x) = x² / (x² + ${SOFT_WIDTH.toLocaleString('ru-RU')}²). Рост замедляется у 1, снижение — у 0. Шаг метода Рунге — Кутты 4-го порядка равен ${(1/SUBSTEPS).toLocaleString('ru-RU')}.`
    : 'Показаны исходные связи. Для расчёта добавляется плавное замедление у границ 0 и 1.';
  const general = $('generalSystem');
  if (general) general.innerHTML = generalSystemHtml(applied);
  const particular = $('particularSystem');
  if (particular) particular.innerHTML = particularSystemHtml(applied);
  $('equations').innerHTML = state.equations.map((groups, index) =>
    formatEquation(groups, index, applied)
  ).join('');
}