const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const context = vm.createContext({assert});
const scripts = fs.existsSync(path.join(__dirname, 'js')) ? 'js' : 'src/js';
for (const name of ['data','model','equations']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,scripts,name+'.js'),'utf8'),context);
}
vm.runInContext(`
const unit = values => assert(Math.abs(values.reduce((a,b)=>a+b,0)-1)<1e-10);
const equations = buildEquations(DEFAULT_A);
const settings = {
  A: DEFAULT_A, polys: makeDefaultPolys(equations), x0: DEFAULT_X0,
  equations, env: defaultEnv()
};
for(const end of [5,149,500]){
  const m=computeModel({...settings,end});
  assert.equal(m.series.length,end+1);
  assert.deepEqual(m.series[0],DEFAULT_X0);
  assert.deepEqual(m.series[end],m.xFinal);
  assert.equal(calcR(m.alpha,m.series[end]),m.Rfinal);
  assert(m.series.flat().every(v=>v>0&&v<1));
  unit(m.alpha);
  assert.deepEqual(m.series[5],simulate({...settings,end:5})[5]);
}
const v=DEFAULT_X0;
const f = x => Math.min(1, x + .2*x*x + .2*x*x*x);
for (const p of Object.values(settings.polys)) {
  assert(Math.abs(evalPoly(p,.5)-f(.5)) < 1e-12);
}
for (const p of settings.env) {
  const samples = Array.from({length:501},(_,t)=>evalPoly(p,t));
  assert(samples.every(x=>x>0 && x<3));
  assert.notEqual(samples[0],samples[149]);
}
const gain = f(v[11]) * f(v[14]) * saturation(1 - v[0]);
const loss = f(v[10]) * f(v[16]) * saturation(v[0]);
const rhs = gain * .024 - loss * .001;
assert(Math.abs(derivatives(v,0,settings)[0] - rhs) < 1e-12);
assert.equal(saturation(0),0);
assert(saturation(.01) < saturation(.2));
assert(derivatives([0,...v.slice(1)],0,settings)[0] > 0);
assert(derivatives([1,...v.slice(1)],0,settings)[0] < 0);
const edges = equations.flat().flatMap(g => g.edges);
assert.equal(edges.length,92);
assert.equal(new Set(edges.map(e=>e.key)).size,92);
for (const [i,groups] of equations.entries()) {
  const html = formatEquation(groups,i,true);
  for (const {edges,sign} of groups) {
    for (const edge of edges) {
      assert.equal(DEFAULT_A[edge.source][i],sign);
      assert(html.includes(formatEdge(edge,sign)));
    }
  }
}
const before = derivatives(v,2,settings)[0];
settings.env[0].c += .1;
assert(Math.abs(derivatives(v,2,settings)[0]-before-.2*gain)<1e-12);
const disabled = equations.map(groups => groups.map(group => ({...group, drivers: []})));
assert.deepEqual(simulate({...settings, equations: disabled, end: 5}).at(-1),v);
assert(!formatEquation(equations[0],0,false).includes('H('));
assert(formatEquation(equations[0],0,true).includes('H(1−V₁)'));
assert(formatEquation(disabled[0],0,true).includes('= </span>0'));
const limits = generatedTargets(v);
assert(limits.every((target,i)=>target>=v[i] && target<=1));
assert.equal(new Set(limits).size>1,true);
assert.equal(getQuality(9,.75),.25);
assert.equal(getQuality(7,.75),.75);
`,context);
console.log('OK');
