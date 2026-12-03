/* P1 Visão Geral: "Como estamos?" (mudanças M3 a M7 da proposta). */
(function () {
  const { icon, f1, f0, delta, info, note, tag, legendItem, scaleBar, hbars, divbars, esc } = UI;
  const anoLabel = (d) => (d.temAnterior ? String(d.ano - 1) : 'ano anterior');

  function cardNota(d) {
    const sobre = d.acimaBrasil;
    const frase = `Acima do Brasil em <b>${sobre} de 4 eixos</b>. `
      + (d.temAnterior
        ? (d.nota > d.ant ? `Subiu <b>${f1(d.nota - d.ant)}</b> em relação a ${d.ano - 1}.` : d.nota < d.ant ? `Caiu <b>${f1(d.ant - d.nota)}</b> em relação a ${d.ano - 1}.` : `Igual a ${d.ano - 1}.`)
        : 'Não há ano anterior comparável: a série começa em 2024.');
    return `<section class="card span-4 card-fill has-note">${note('M4')}
      <div class="card-hd"><h2 class="ttl">Nota geral <span class="sub">escala de 0 a 10</span></h2>${info('nota-geral')}</div>
      <div class="kpi-row">
        <div class="kpi kpi-lg num">${f1(d.nota)}</div>
        <div class="deltas">
          <span style="display:flex;align-items:center;gap:2px">${delta(d.nota, d.ant, 'vs ' + anoLabel(d))}${d.temAnterior ? info('var-ano') : ''}</span>
          ${delta(d.nota, d.brasil, 'vs Brasil')}
        </div>
      </div>
      ${scaleBar(d.nota, d.brasil)}
      <p class="reading">${frase}</p>
      <div class="legend-row">
        <div class="legend">${legendItem('var(--data)', 'Nota geral')}</div>
        <div class="legend"><span class="lg"><i class="line" style="background:var(--ref-brasil)"></i>Média Brasil <b class="num">${f1(d.brasil)}</b></span>${info('brasil')}</div>
      </div>
    </section>`;
  }

  /* Quem respondeu: anel de cobertura com ícone no centro, no mesmo padrão de "Quem respondeu este eixo"
     (P2). Embaixo do anel: público, número de respondentes, cobertura e variação contra o ano anterior.
     Aviso em vermelho só quando algo fica abaixo do mínimo. */
  function tileAnel(key, ic, nome, n, ant, cob, cobTxt, aviso, d) {
    const x = ant == null ? null : n - ant;
    const dv = x == null ? `<span class="delta flat">${d.temAnterior ? '' : 'Sem ano anterior comparável'}</span>`
      : `<span class="delta ${x > 0 ? 'up' : x < 0 ? 'down' : 'flat'}">${x > 0 ? icon('caret--up') : x < 0 ? icon('caret--down') : ''}${x > 0 ? '+' : x < 0 ? '−' : ''}${f0(Math.abs(x))} vs ${d.ano - 1}</span>`;
    return `<div class="donut-tile">
      ${UI.donut(cob, ic, { size: 72, stroke: 8, aria: `${nome}: ${cob}% ${cobTxt}` })}
      <div class="donut-txt">
        <span class="donut-name">${nome}${info(key)}</span>
        <b class="num">${f0(n)}</b>
        <span class="muted"><b class="num">${cob}%</b> ${cobTxt}</span>
        ${dv}
        ${aviso ? `<span class="status low">${icon('warning--alt')}${aviso}</span>` : ''}
      </div>
    </div>`;
  }

  function cardRespondentes(d) {
    const r = d.resp, a = d.respAnt;
    const pctEsc = r.escolas.n ? Math.round(r.escolas.acima / r.escolas.n * 100) : 0;
    const abaixo = r.escolas.n - r.escolas.acima;
    return `<section class="card span-8 card-fill resp-eixo resp-geral has-note">${note('M5')}
      <div class="card-hd"><h2 class="ttl">Quem respondeu</h2><span class="spacer"></span>${tag('parcial')}</div>
      <div class="donuts">
        ${tileAnel('resp-estudantes', 'education', 'Estudantes', r.estudantes.n, a && a.estudantes, r.estudantes.cob, `das matrículas (mín. ${r.minimo}%)`, r.estudantes.cob < r.minimo ? 'abaixo do mínimo' : '', d)}
        ${tileAnel('resp-professores', 'user--multiple', 'Professores', r.professores.n, a && a.professores, r.professores.cob, 'do quadro', '', d)}
        ${tileAnel('resp-gestores', 'events', 'Equipe gestora', r.gestores.n, a && a.gestores, 100, 'das escolas com direção', '', d)}
        ${tileAnel('resp-escolas', 'building', 'Escolas', r.escolas.n, a && a.escolas, pctEsc, 'com respostas suficientes', abaixo > 0 ? `${f0(abaixo)} abaixo do mínimo` : '', d)}
      </div>
      <div class="legend-row">
        <div class="legend">${legendItem('var(--data)', 'Responderam')}${legendItem('#E0E0E0', 'Não responderam')}</div>
        <div class="legend"><span class="lg">O número em destaque é o total de respondentes</span></div>
      </div>
    </section>`;
  }

  function cardEixo(e, d, i) {
    return `<section class="card span-3 ${i === 0 ? 'has-note' : ''}">${i === 0 ? note('M6') : ''}
      <div class="card-hd"><h2 class="ttl">${icon(e.icon, 'icon-20')}${e.nome}</h2>${info('eixo-' + e.id)}</div>
      <div class="kpi-row">
        <div class="kpi num">${f1(e.nota)}</div>
        <div class="deltas">${delta(e.nota, e.ant, 'vs ' + anoLabel(d), {})}${delta(e.nota, e.brasil, 'vs Brasil')}</div>
      </div>
      ${scaleBar(e.nota, e.brasil)}
      <div class="card-ft"><span class="muted">${e.comps.length} componentes</span><a class="btn btn-ghost btn-sm" href="#/eixos?eixo=${e.id}">Ver eixo${icon('arrow--right')}</a></div>
      <div class="legend-row">
        <div class="legend">${legendItem('var(--data)', 'Nota do eixo')}</div>
        <div class="legend"><span class="lg"><i class="line" style="background:var(--ref-brasil)"></i>Brasil <b class="num">${f1(e.brasil)}</b></span></div>
      </div>
    </section>`;
  }

  function chartLegend() {
    return `<div class="legend-row">
      <div class="legend">${legendItem('var(--data)', 'Nota do componente')}</div>
      <div class="legend"><span class="lg"><i class="line" style="background:var(--ref-brasil)"></i>Média Brasil</span></div>
    </div>`;
  }

  function cardTop(title, key, items, hasNote) {
    return `<section class="card span-4 ${hasNote ? 'has-note' : ''}">${hasNote ? note('M7') : ''}
      <div class="card-hd"><h2 class="ttl">${title}</h2>${info(key)}</div>
      ${hbars(items, { width: 400, labelW: 185, aria: title })}
      <div class="card-ft"><span class="muted">de ${items.length ? '24' : '0'} componentes</span><a class="btn btn-ghost btn-sm" href="#/eixos">Ver todos os componentes${icon('arrow--right')}</a></div>
      ${chartLegend()}
    </section>`;
  }

  function cardMudou(d, ref) {
    const useAno = ref === 'ano';
    let body;
    if (useAno && !d.temAnterior) {
      body = `<div class="placeholder" style="min-height:200px;border:0">${icon('information', 'icon-24')}<p>${d.ano} é o primeiro ano da série.<br>Não há ano anterior comparável.</p>
        <button class="btn btn-ghost btn-sm" data-act="mudou" data-val="brasil">Comparar com o Brasil${icon('arrow--right')}</button></div>`;
    } else {
      const ds = d.comps.map((c) => ({ nome: c.nome, d: Math.round((c.nota - (useAno ? c.ant : c.brasil)) * 10) / 10 }));
      const sorted = ds.slice().sort((a, b) => b.d - a.d);
      const items = [...sorted.slice(0, 3), ...sorted.slice(-3)];
      body = divbars(items, { width: 400, labelW: 175, aria: 'Maiores altas e quedas' })
        + `<div class="legend-row"><div class="legend">${legendItem('var(--up)', 'Alta')}${legendItem('var(--down)', 'Queda')}</div>
           <div class="legend"><span class="lg">Referência: <b>${useAno ? d.ano - 1 : 'média Brasil'}</b></span></div></div>`;
    }
    return `<section class="card span-4">
      <div class="card-hd"><h2 class="ttl">O que mudou</h2>${info('mudou')}</div>
      <div class="line-tabs" role="group" aria-label="Comparar com">
        <button data-act="mudou" data-val="ano" aria-pressed="${useAno}">vs ano anterior</button>
        <button data-act="mudou" data-val="brasil" aria-pressed="${!useAno}">vs Brasil</button>
      </div>
      ${body}
    </section>`;
  }

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER['visao-geral'] = function (state) {
    const d = DATA.compute(state.f);
    const byNota = d.comps.slice().sort((a, b) => b.nota - a.nota);
    return `
      <div class="page-q" style="position:relative">${note('M3')}<h1>Como estamos?</h1><p>Nota geral, quem respondeu, os 4 eixos e o que mais pesa no resultado.</p></div>
      <div class="grid">${cardNota(d)}${cardRespondentes(d)}</div>
      <div class="grid row-gap">${d.eixos.map((e, i) => cardEixo(e, d, i)).join('')}</div>
      <div class="grid row-gap">
        ${cardTop('Pontos fortes', 'fortes', byNota.slice(0, 5), true)}
        ${cardTop('Pontos de atenção', 'atencao', byNota.slice(-5).reverse(), false)}
        ${cardMudou(d, state.ui.mudouRef)}
      </div>`;
  };
})();
