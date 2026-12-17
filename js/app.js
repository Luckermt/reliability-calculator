function renderMatrix() {
  const wrap = document.getElementById('matrixWrap');
  let html = '<table class="matrix"><thead><tr><th></th>';
  for (let j = 0; j < N; j++) html += `<th>${SHORT[j]}</th>`;
  html += '</tr></thead><tbody>';
  for (let i = 0; i < N; i++) {
    html += `<tr><th class="rowh">${SHORT[i]}</th>`;
    for (let j = 0; j < N; j++) {
      const v = state.A[i][j];
      const cls = v === 1 ? 'c1' : v === -1 ? 'cm1' : 'c0';
      html += `<td class="${cls}">${v === 0 ? '' : v}</td>`;
    }
    html += '</tr>';
  }
  html += '</tbody></table>';
  wrap.innerHTML = html;
}

function renderExpertTable() {
  const tbody = document.getElementById('expertTbody');
  let html = '';
  for (let i = 0; i < N; i++) {
    const incoming = [], outgoing = [], reasons = [];
    for (let j = 0; j < N; j++) {
      if (state.A[j][i] !== 0) {
        const w = state.A[j][i];
        const cls = w < 0 ? 'tag-neg' : 'tag-in';
        incoming.push(`<span class="tag ${cls}">${SHORT[j]} ${w > 0 ? '+' : ''}${w}</span>`);
        const key = `${j}_${i}`;
        if (EDGE_REASONS[key]) {
          reasons.push(`<div><b>${SHORT[j]} → ${SHORT[i]}:</b> ${EDGE_REASONS[key]}</div>`);
        }
      }
      if (state.A[i][j] !== 0) {
        const w = state.A[i][j];
        const cls = w < 0 ? 'tag-neg' : 'tag-out';
        outgoing.push(`<span class="tag ${cls}">${SHORT[j]} ${w > 0 ? '+' : ''}${w}</span>`);
      }
    }
    html += `<tr>
      <td><b>${LABELS[i]}</b></td>
      <td>${incoming.join(' ') || '<i style="color:#aaa">нет</i>'}</td>
      <td>${outgoing.join(' ') || '<i style="color:#aaa">нет</i>'}</td>
      <td style="color:#555;font-size:11px;line-height:1.4">${reasons.join('') || '<i style="color:#aaa">—</i>'}</td>
    </tr>`;
  }
  tbody.innerHTML = html;
}

const $ = id => document.getElementById(id);
const each = fn => Array.from({length:N}, (_,i)=>fn(i));
const random = (lo,hi) => +(lo+Math.random()*(hi-lo)).toFixed(2);
function defaults() {
  const equations = buildEquations(DEFAULT_A);
  return {
    A: DEFAULT_A,
    x0: DEFAULT_X0.slice(),
    env: defaultEnv(),
    polys: makeDefaultPolys(equations),
    equations,
    target: each(() => 0.5),
    end: T_MAX - 1,
    t: 0,
    lines: new Set(each(i => i))
  };
}
let state=defaults(), timer, model, scores;
const num=(v,min,max,title)=>`<input type="number" aria-label="${title}" value="${v}" min="${min}" max="${max}" step="0.01">`;
function bindNumber(el,obj,key,callback=update){
  el.oninput=()=>{
    if(!Number.isFinite(el.valueAsNumber)) return;
    obj[key]=clamp(el.valueAsNumber,+el.min,+el.max);
    callback();
  };
  el.onblur=()=>el.value=obj[key];
}
function factors(){
  $('inputs').innerHTML='<div class="factor"><b>Фактор</b><b>x₀</b></div>'+each(i=>
    `<div class="factor"><span>${LABELS[i]}</span>${num(state.x0[i],0,1,'x₀ '+LABELS[i])}</div>`).join('');
  $('inputs').querySelectorAll('input').forEach((el,k)=>bindNumber(el,state.x0,k));
  $('targets').innerHTML=each(i=>`<label><b>${SHORT[i]}</b>${num(state.target[i],0,1,LABELS[i])}<span>${RAW_LABELS[i]}</span></label>`).join('');
  $('resetTargets').onclick=()=>{state.target=each(()=>.5);factors();radars()};
  $('targets').querySelectorAll('input').forEach((el,i)=>bindNumber(el,state.target,i,radars));
}
function randomPoly(env, key) {
  if (env) {
    const base = defaultEnv()[key];
    const scale = random(0.45, 1.65);
    return Object.fromEntries(Object.entries(base).map(([name, value]) =>
      [name, Number((value * scale).toPrecision(6))]
    ));
  }
  return { a: random(0.1, 0.5), b: random(0.2, 0.8), c: random(0.9, 1.5), d: random(0.15, 0.5) };
}

function editor(id){
  const env=id==='env', root=$(id), data=state[id];
  root.innerHTML='<div class="row"><button>Сгенерировать все</button><button>Сбросить все</button></div>';
  root.children[0].children[0].onclick=()=>{
    for(const k in data) data[k]=randomPoly(env,k);
    editor(id); showEquations(); update();
  };
  root.children[0].children[1].onclick=()=>{
    state[id]=env?defaultEnv():makeDefaultPolys(state.equations);
    editor(id); showEquations(); update();
  };
  const ids=Object.fromEntries(state.equations.flat().flatMap(g=>g.edges.map(e=>[e.key,e.number])));
  for(const [key,p] of Object.entries(data)){
    const [i,j]=key.split('_').map(Number);
    const title=env?'R'+toSub(i+1)+' '+ENVIRONMENT[i]:'f'+toSub(ids[key])+' · '+LABELS[i]+' → '+LABELS[j];
    const row=document.createElement('div');
    row.className='poly';
    if (!env) row.id = 'fn' + ids[key];
    row.innerHTML='<strong>'+title+'</strong>'+Object.keys(p).map(k=>
      `<label>${k} ${num(p[k],-10,10,title+' '+k)}</label>`).join('')+'<button>Случайно</button>';
    const fields=row.querySelectorAll('input');
    fields.forEach((el,n)=>{
      if(env)el.step='any';
      bindNumber(el,p,Object.keys(p)[n],()=>{showEquations();update()});
    });
    row.querySelector('button').onclick=()=>{
      Object.assign(p,randomPoly(env,key));
      fields.forEach((el,n)=>el.value=Object.values(p)[n]);
      showEquations(); update();
    };
    root.append(row);
  }
}
function controls(){
  $('end').value=state.end;
  $('end').onchange=e=>{
    stop();
    state.end=clamp(Math.round(+e.target.value||state.end),5,500);
    e.target.value=state.t=state.end;
    update();
  };
  renderEquations();
  factors(); editor('env'); editor('polys'); legend(); update();
}
function update(){
  model=computeModel(state);
  scores=model.scores;
  drawEnvironment();
  $('metrics').innerHTML=[['Начальная R(0)',model.R0],['Итоговая R('+state.end+')',model.Rfinal],['Изменение ΔR',model.dR]].map(([label,v],i)=>
    `<article>${label}<b style="color:${i===2&&v<0?'#c23950':''}">${i===2&&v>0?'+':''}${v.toFixed(4)}</b></article>`).join('');

  $('time').max=state.end;
  radars(); selectTime(state.t);
}
function selectTime(t){
  state.t=t; profile();
  $('time').value=t;
  $('current').value=`t = ${t} · R = ${scores[t].toFixed(4)}`;
  for(const el of $('radars').children) el.classList.toggle('selected',+el.dataset.t===t);
  chart();
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='▶ Пуск'}
$('play').onclick=()=>{
  if(timer)return stop();
  if(state.t===state.end)selectTime(0);
  $('play').textContent='Ⅱ Пауза';
  timer=setInterval(()=>{
    selectTime(state.t+1);
    if(state.t===state.end)stop();
  },65);
};
$('scrub').oninput=$('time').oninput=e=>{stop();selectTime(+e.target.value)};
$('norm').onclick=()=>{
  const hidden=$('targets').hidden=!$('targets').hidden;
  $('resetTargets').hidden = hidden;
  $('norm').setAttribute('aria-expanded', !hidden);
  $('norm').textContent=hidden?'Задать условия':'Скрыть условия';
};
const randomX=()=>each(()=>random(.1,.9));
for(const [id,key,make] of [['randomX','x0',randomX],['resetX','x0',()=>DEFAULT_X0.slice()]]){
  $(id).onclick=()=>{state[key]=make();factors();update()};
}
$('generate').onclick=()=>{
  stop();state.t=0;
  state.x0 = each(i => BAD_FACTORS.includes(i) ? random(.55, .75) : random(.05, .30));
  state.target = generatedTargets(state.x0);
  state.lines = new Set(each(i => i));
  state.env = state.env.map((_,i) => randomPoly(true,i));
  for(const key in state.polys)state.polys[key]=randomPoly(false);
  controls();
};
$('reset').onclick=()=>{stop();state=defaults();controls()};
$('csv').onclick=()=>{
  const rows=[['t','R',...LABELS],...model.series.map((v,t)=>[t,scores[t],...v])];
  const csv=rows.map(row=>row.map(v=>String(v).replace('.',',')).join(';')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.download='reliability.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
document.querySelectorAll('nav button').forEach(btn=>btn.onclick=()=>{
  stop();
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b===btn));
  document.querySelectorAll('section').forEach(s=>s.hidden=s.id!==btn.dataset.tab);
  chart();
  drawEnvironment();
});
for (const id of ['equations', 'particularSystem']) {
  $(id).onclick = event => {
    const link = event.target.closest('.fn');
    if (!link) return;
    event.preventDefault();
    document.querySelector('[data-tab="links"]').click();
    const row = document.querySelector(link.hash);
    if (!row) return;
    row.scrollIntoView({block: 'center'});
    row.querySelector('input').focus({preventScroll: true});
  };
}
const blue='#3b82f6', red='#dc2626';
const percent=x=>(100*x).toFixed(1)+'%';
function drawRadar(canvas,t,active=-1){
  const big=canvas.id==='big', w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const scale=Math.max(2,window.devicePixelRatio);
  if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.translate(w/2,h/2);
  const radius=Math.min(w/2-(big?38:24),h*(big?.36:.425));
  const values=model.series[t];
  function point(i,r){
    const a=2*Math.PI*i/N;
    return [Math.sin(a)*r,-Math.cos(a)*r];
  }
  function polygon(data,stroke,width,fill){
    ctx.beginPath();
    data.forEach((v,i)=>ctx.lineTo(...point(i,v*radius)));
    ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
  }
  function dot(i,v,color,r,outline=false){
    ctx.beginPath();ctx.arc(...point(i,v*radius),r,0,2*Math.PI);
    ctx.fillStyle=color;ctx.fill();
    if(outline){ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke()}
  }
  for(const v of [.25,.5,.75,1])polygon(each(()=>v),'#dce6f3',1);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=(big&&w>400?17:big?14:11)+'px Segoe UI';
  ctx.fillStyle='#64748b';
  SHORT.forEach((name,i)=>{
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(...point(i,radius));ctx.stroke();
    ctx.fillText(name,...point(i,radius+(big?19:13)));
  });
  if(big){
    ctx.textAlign='left';ctx.font='10px Segoe UI';ctx.fillStyle='#98a8bd';
    for(let k=0;k<=4;k++)ctx.fillText(k*25+'%',2,-radius*k/4-3);
  }
  polygon(values,blue,2,'rgba(59,130,246,.35)');
  polygon(state.target,red,big?2:1.5);
  state.target.forEach((v,i)=>dot(i,v,red,big?4:2.5));
  if(active>=0){
    dot(active,values[active],blue,4.5,true);
    dot(active,state.target[active],red,4.5,true);
  }
  canvas.onpointermove=e=>{
    const dx=e.offsetX-w/2,dy=e.offsetY-h/2;
    if(Math.hypot(dx,dy)>radius+28)return canvas.onpointerleave();
    const i=(N+Math.round(Math.atan2(dx,-dy)*N/(2*Math.PI)))%N;
    if(i!==active)drawRadar(canvas,t,i);
    const tip=$('tip');
    tip.innerHTML=`${LABELS[i]}<div>V(t), t = ${t} · ${percent(values[i])}</div><div>Предельные значения · ${percent(state.target[i])}</div>`;
    tip.hidden=false;
    tip.style.left=Math.max(4,Math.min(e.clientX+12,innerWidth-tip.offsetWidth-8))+'px';
    tip.style.top=Math.max(4,Math.min(e.clientY+12,innerHeight-tip.offsetHeight-8))+'px';
  };
  canvas.onpointerleave=()=>{$('tip').hidden=true;if(active>=0)drawRadar(canvas,t)};
}
function profile(){
  drawRadar($('big'),state.t);
  $('scrub').max=state.end;
  $('scrub').value=state.t;
  $('step').value='t = '+state.t.toFixed(2);
  $('blue').textContent='V(t), t = '+state.t.toFixed(2);
}
function radars(){
  profile();
  $('radars').replaceChildren();
  for(let i=0;i<6;i++){
    const t=Math.round(i*state.end/5),cell=document.createElement('button');
    cell.dataset.t=t;
    cell.classList.toggle('selected',t===state.t);
    cell.innerHTML=`t = ${t}<canvas></canvas>`;
    cell.title='Перейти к t = '+t;
    cell.onclick=()=>{stop();selectTime(t)};
    $('radars').append(cell);
    drawRadar(cell.lastChild,t);
  }
}
renderMatrix();renderExpertTable();controls();
new ResizeObserver(()=>{if($('big').clientWidth)radars()}).observe($('big'));
function drawEnvironment() {
  const canvas = $('environmentChart');
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  const colors = ['#245bd5', '#b84b18', '#087f79'];
  const samples = model.series.map((_, t) => environmentAt(state.env, t));
  const top = Math.max(...samples.flat()) || 1;
  const x = t => 68 + (w - 86) * t / state.end;
  const y = v => 14 + (h - 44) * (1 - v / top);
  const format = v => Number(v.toPrecision(4)).toString();
  ctx.font = '12px Segoe UI';
  ctx.textAlign = 'right';
  for (let n = 0; n <= 4; n++) {
    const value = top * n / 4;
    ctx.fillStyle = '#dfe8ee';
    ctx.fillRect(x(0), y(value), w - 86, 1);
    ctx.fillStyle = '#536782';
    ctx.fillText(format(value), x(0) - 7, y(value) + 4);
  }
  ctx.textAlign = 'center';
  for (let n = 0; n <= 5; n++) {
    const t = Math.round(n * state.end / 5);
    ctx.fillText(t, x(t), h - 9);
  }
  $('environmentLegend').innerHTML = ENVIRONMENT.map((name, i) => {
    ctx.beginPath();
    samples.forEach((values, t) => ctx.lineTo(x(t), y(values[i])));
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 2.5;
    ctx.stroke();
    return '<span style="color:' + colors[i] + '">━ R' + toSub(i+1) + ' ' + name +
      ' · ' + format(samples[0][i]) + ' → ' + format(samples.at(-1)[i]) + '</span>';
  }).join('');
}
new ResizeObserver(drawEnvironment).observe($('environmentChart'));