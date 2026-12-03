/* P3 NPS e Satisfação: "Eles recomendariam a escola?" (mudança M10).
   Os 3 NPS ficam lado a lado e o clique escolhe o público do detalhe. O gauge nativo do Power BI
   não colore zonas, por isso o NPS vira cartão com etiqueta de zona e barra de zonas. */
(function () {
  const { icon, f0, info, note, legendItem, stack, esc } = UI;
  const ZCOL = ['#C8381A', '#E8912A', '#6CC3A0', '#12805C'];
  const ZFG = ['#fff', '#3D2000', '#0B3D2B', '#fff'];
  const NPS3 = ['#C8381A', '#C9C5D3', '#12805C']; // detrator, neutro, promotor
  const SAT = ['#12805C', '#6CC3A0', '#E8912A', '#C8381A'];
  const SAT_FG = ['#fff', '#0B3D2B', '#3D2000', '#fff'];
  const SAT_LBL = ['Muito satisfeito', 'Satisfeito', 'Pouco satisfeito', 'Insatisfeito'];
  const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);

  window.PAGES_ENTER = window.PAGES_ENTER || {};
  window.PAGES_ENTER.nps = function (state) { if (!state.ui.npsPub) state.ui.npsPub = 'Estudantes'; };

  function dnps(v, ref, label, unit) {
    if (ref == null) return `<span class="delta flat">${icon('information')}Sem ano anterior comparável</span>`;
    const d = v - ref, cls = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
    return `<span class="delta ${cls}">${d > 0 ? icon('caret--up') : d < 0 ? icon('caret--down') : ''}<span class="num">${sgn(d)} ${unit}</span>&nbsp;${label}<span class="ref num">&nbsp;(${ref})</span></span>`;
  }

  function zonaBar(v) {
    const pos = (v + 100) / 2; // -100..100 -> 0..100%
    return `<div class="zbar" role="img" aria-label="NPS ${v}, zona ${DATA.ZONAS.find((z) => v < z.max)?.nome || 'Excelência'}">
      ${DATA.ZONAS.map((z, i) => `<span style="flex:${z.max - z.min};background:${ZCOL[i]}"></span>`).join('')}
      <b class="zmark" style="left:calc(${pos}% - 2px)"></b></div>
      <div class="zticks"><span>−100</span><span>0</span><span>50</span><span>75</span><span>100</span></div>`;
  }

  function cardNps(x, sel, d) {
    const zi = DATA.ZONAS.indexOf(x.zona);
    return `<button class="card nps-card ${sel ? 'sel' : ''}" data-set="npsPub" data-val="${esc(x.pub)}" aria-pressed="${sel}">
      <div class="card-hd"><h2 class="ttl">${icon({ Estudantes: 'education', Professores: 'user--multiple', 'Equipe gestora': 'events' }[x.pub], 'icon-20')}${x.pub}</h2>
        <span class="radio ${sel ? 'on' : ''}" aria-hidden="true">${sel ? icon('checkmark') : ''}</span></div>
      <div class="kpi-row">
        <div class="kpi num nps-kpi">${x.nps}</div>
        <div class="deltas">
          <span class="zone-tag" style="background:${ZCOL[zi]};color:${ZFG[zi]}">Zona ${x.zona.nome}</span>
          ${dnps(x.nps, x.ant && x.ant.nps, 'vs ' + (d.ano - 1), 'pts')}
          ${dnps(x.nps, x.brasil.nps, 'vs Brasil', 'pts')}
        </div>
      </div>
      ${zonaBar(x.nps)}
      <p class="reading">${f0(x.n)} respostas</p>
    </button>`;
  }

  function detalheEstudantes(state, x, d) {
    const series = DATA.SERIES[state.f.etapa];
    const sx = state.ui.npsSerie && series.includes(state.ui.npsSerie) ? state.ui.npsSerie : '';
    const y = sx ? DATA.nps(state.f, sx)[0] : x;
    const cardPart = (lbl, cls, pct, ant, br, n) => `<div class="part ${cls}">
      <div class="part-hd"><i style="background:${{ det: NPS3[0], neu: NPS3[1], pro: NPS3[2] }[cls]}"></i>${lbl}</div>
      <div class="part-v num">${pct}%</div><div class="part-n num">${f0(n)} respostas</div>
      ${dnps(pct, ant, 'vs ' + (d.ano - 1), 'pp')}${dnps(pct, br, 'vs Brasil', 'pp')}</div>`;
    const nOf = (p) => Math.round(y.n * p / 100);
    return `<section class="card span-6">
      <div class="card-hd"><h2 class="ttl">Estudantes: promotores, neutros e detratores</h2>${info('nps-barra')}</div>
      <div class="line-tabs" role="group" aria-label="Série do estudante">
        <button data-set="npsSerie" data-val="" aria-pressed="${!sx}">Todas</button>
        ${series.map((s) => `<button data-set="npsSerie" data-val="${esc(s)}" aria-pressed="${sx === s}">${s}</button>`).join('')}
      </div>
      ${stack([y.D, y.N, y.P], NPS3, { h: 40, fg: ['#fff', '#1E1A26', '#fff'], labels: ['Detratores', 'Neutros', 'Promotores'], minLabel: 6, aria: 'Detratores, neutros e promotores' })}
      <p class="reading">A barra soma 100% de quem respondeu. Número de respostas e percentual vêm da mesma conta.</p>
      <div class="parts">
        ${cardPart('Promotores (9 e 10)', 'pro', y.P, y.ant && y.ant.P, y.brasil.P, nOf(y.P))}
        ${cardPart('Neutros (7 e 8)', 'neu', y.N, y.ant && y.ant.N, y.brasil.N, nOf(y.N))}
        ${cardPart('Detratores (0 a 6)', 'det', y.D, y.ant && y.ant.D, y.brasil.D, nOf(y.D))}
      </div>
      <div class="legend-row"><div class="legend">${legendItem(NPS3[0], 'Detratores')}${legendItem(NPS3[1], 'Neutros')}${legendItem(NPS3[2], 'Promotores')}</div>
        <div class="legend"><span class="lg">pp: pontos percentuais</span></div></div>
    </section>`;
  }

  function detalheOutro(x, d) {
    return `<section class="card span-6">
      <div class="card-hd"><h2 class="ttl">${x.pub}: promotores, neutros e detratores</h2>${info('nps-barra')}</div>
      ${stack([x.D, x.N, x.P], NPS3, { h: 40, fg: ['#fff', '#1E1A26', '#fff'], labels: ['Detratores', 'Neutros', 'Promotores'], minLabel: 6 })}
      <p class="reading">A barra soma 100% de quem respondeu.</p>
      <div class="parts">
        ${[['Promotores (9 e 10)', 'pro', 'P'], ['Neutros (7 e 8)', 'neu', 'N'], ['Detratores (0 a 6)', 'det', 'D']].map(([l, c, k]) => `<div class="part ${c}">
          <div class="part-hd"><i style="background:${{ det: NPS3[0], neu: NPS3[1], pro: NPS3[2] }[c]}"></i>${l}</div>
          <div class="part-v num">${x[k]}%</div><div class="part-n num">${f0(Math.round(x.n * x[k] / 100))} respostas</div>
          ${dnps(x[k], x.ant && x.ant[k], 'vs ' + (d.ano - 1), 'pp')}${dnps(x[k], x.brasil[k], 'vs Brasil', 'pp')}</div>`).join('')}
      </div>
      <div class="legend-row"><div class="legend">${legendItem(NPS3[0], 'Detratores')}${legendItem(NPS3[1], 'Neutros')}${legendItem(NPS3[2], 'Promotores')}</div>
        <div class="legend"><span class="lg">pp: pontos percentuais</span></div></div>
    </section>`;
  }

  function cardSatisfacao(state, pub) {
    let body;
    if (pub === 'Estudantes') {
      body = `<div class="placeholder" style="min-height:300px;border:0">${icon('information', 'icon-24')}
        <p><b>Estudantes não respondem itens de satisfação.</b><br>Escolha Professores ou Equipe gestora nos cartões acima.</p></div>`;
    } else {
      const its = DATA.satisfacao(state.f, pub);
      body = `<div class="sat-list">${its.map((it) => `<div class="sat-row"><span class="sat-lbl">${esc(it.item)}</span>${stack(it.pct, SAT, { h: 22, fg: SAT_FG, labels: SAT_LBL, minLabel: 7 })}</div>`).join('')}</div>
        <div class="legend-row"><div class="legend">${SAT_LBL.map((l, i) => legendItem(SAT[i], l)).join('')}</div>
        <div class="legend"><span class="lg">Ordenado por “muito satisfeito”</span></div></div>`;
    }
    return `<section class="card span-6">
      <div class="card-hd"><h2 class="ttl">Satisfação por item: ${pub}</h2>${info('satisfacao')}</div>${body}</section>`;
  }

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.nps = function (state) {
    const d = DATA.compute(state.f);
    const xs = DATA.nps(state.f);
    const pub = state.ui.npsPub || 'Estudantes';
    const x = xs.find((y) => y.pub === pub);
    return `
      <div class="page-q"><h1>Eles recomendariam a escola?</h1><p>Compare os 3 públicos e clique num deles para ver o detalhe abaixo.</p>
        <span class="spacer" style="flex:1"></span><a class="btn btn-ghost" href="#/sobre-os-dados?sec=nps">Como o NPS é calculado${icon('arrow--right')}</a>${info('nps')}</div>
      <div class="grid has-note-wrap">${note('M10')}${xs.map((y) => `<div class="span-4">${cardNps(y, y.pub === pub, d)}</div>`).join('')}</div>
      <div class="section-hd">
        <h2>Detalhes do NPS <span class="muted">·</span> ${esc(pub)}</h2>
        <div class="legend">${DATA.ZONAS.map((z, i) => legendItem(ZCOL[i], `${z.nome} (${z.min} a ${z.max})`)).join('')}</div>
      </div>
      <div class="grid">
        ${pub === 'Estudantes' ? detalheEstudantes(state, x, d) : detalheOutro(x, d)}
        ${cardSatisfacao(state, pub)}
      </div>`;
  };
})();
