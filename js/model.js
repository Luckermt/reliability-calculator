'use strict';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const ENVIRONMENT = ['Бюджет', 'Дедлайны', 'Форс-мажор'];
const SOFT_WIDTH = 0.3;
const SUBSTEPS = 4;

function defaultEnv() {

  return [
    { a: -0.004,  b: 0.03,    c: -0.04, d: 0.024 },
    { a:  0.0006, b: -0.005,  c:  0.011, d: 0.0005 },
    { a:  0.0003, b: -0.0025, c:  0.006, d: 0.0005 }
  ];
}


function buildEquations(matrix) {
  let number = 0;
  return matrix.map((_, target) => [1, -1].map(sign => {
    const edges = [];
    matrix.forEach((row, source) => {
      if (row[target] === sign) {
        edges.push({ source, target, key: source + '_' + target, number: ++number });
      }
    });
    const beneficial = (sign === 1) !== BAD_FACTORS.includes(target);
    return { sign, edges, drivers: beneficial ? [0] : [1, 2] };
  }));
}

function makeDefaultPolys(equations) {
  const polys = {};
  for (const { edges } of equations.flat()) {
    for (const { key } of edges) polys[key] = { a: 0.2, b: 0.2, c: 1, d: 0 };
  }
  return polys;
}

function evalPoly({ a, b, c, d }, x) {
  return ((a * x + b) * x + c) * x + d;
}

function saturation(distance) {
  const square = distance * distance;
  return square / (square + SOFT_WIDTH ** 2);
}

function termValue({ drivers, edges }, values, environment, polys) {
  let product = 0;
  for (const driver of drivers) product += environment[driver];
  for (const { key, source } of edges) {
    product *= clamp(evalPoly(polys[key], values[source]), 0, 1);
  }
  return product;
}

function environmentAt(env, time, horizon = T_MAX) {
  const tau = horizon > 0 ? time / horizon : 0;
  return env.map(p => clamp(evalPoly(p, tau), 0, 3));
}

function derivatives(values, time, { equations, polys, env, end = T_MAX }) {
  const environment = environmentAt(env, time, end);
  const bounded = values.map(v => clamp(v, 0, 1));
  return equations.map((groups, i) => {
    let rate = 0;
    for (const group of groups) {
      const distance = group.sign > 0 ? 1 - bounded[i] : bounded[i];
      rate += group.sign * saturation(distance) * termValue(group, bounded, environment, polys);
    }
    return rate;
  });
}

function rk4Step(values, time, h, settings) {
  const shift = (k, dt) => values.map((v, i) => v + dt * k[i]);
  const k1 = derivatives(values, time, settings);
  const k2 = derivatives(shift(k1, h / 2), time + h / 2, settings);
  const k3 = derivatives(shift(k2, h / 2), time + h / 2, settings);
  const k4 = derivatives(shift(k3, h), time + h, settings);
  return values.map((v, i) => {
    const slope = (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6;
    return clamp(v + h * slope, 0, 1);
  });
}

function simulate(settings) {
  let values = settings.x0.slice();
  const series = [values];
  const h = 1 / SUBSTEPS;
  for (let t = 0; t < settings.end; t++) {
    for (let step = 0; step < SUBSTEPS; step++) {
      values = rk4Step(values, t + step * h, h, settings);
    }
    series.push(values);
  }
  return series;
}

function pageRank(matrix) {
  const size = matrix.length;
  const damping = 0.85;
  const transitions = matrix.map(row => {
    const degree = row.reduce((sum, v) => sum + Math.abs(v), 0);
    return row.map(v => degree ? Math.abs(v) / degree : 1 / size);
  });
  let weights = Array(size).fill(1 / size);
  for (let iteration = 0; iteration < 300; iteration++) {
    const next = Array(size).fill((1 - damping) / size);
    transitions.forEach((row, i) => {
      row.forEach((probability, j) => {
        next[j] += damping * probability * weights[i];
      });
    });
    const converged = next.every((v, i) => Math.abs(v - weights[i]) < 1e-14);
    weights = next;
    if (converged) break;
  }
  return weights;
}

const RELIABILITY_WEIGHTS = pageRank(DEFAULT_A);
const getQuality = (i, value) => BAD_FACTORS.includes(i) ? 1 - value : value;

function calcR(alpha, values) {
  return values.reduce((sum, v, i) => sum + alpha[i] * getQuality(i, v), 0);
}

function computeModel(settings) {
  const alpha = settings.A === DEFAULT_A ? RELIABILITY_WEIGHTS : pageRank(settings.A);
  const series = simulate(settings);
  const scores = series.map(values => calcR(alpha, values));
  const R0 = scores[0];
  const Rfinal = scores.at(-1);
  return { series, scores, alpha, xFinal: series.at(-1), R0, Rfinal, dR: Rfinal - R0 };
}

function generatedTargets(initial) {
  const count = initial.length;
  let outline = initial.slice();
  for (let pass = 0; pass < 3; pass++) {
    outline = outline.map((v, i) => {
      const prev = outline[(i + count - 1) % count];
      const next = outline[(i + 1) % count];
      return Math.max(initial[i], 0.4 * v + 0.3 * (prev + next));
    });
  }
  return outline.map(v => Math.min(1, Math.round((v + 0.07) * 100) / 100));
}
