/* P2 Eixos: "Em que ponto do eixo está o problema?" (mudanças M8 e M9).
   As 4 abas de eixo do painel atual viram uma página com seletor. */
(function () {
  const { icon, f1, f0, signed, delta, info, note, tag, legendItem, scaleBar, hbars, esc } = UI;

  window.PAGES_ENTER = window.PAGES_ENTER || {};
  window.PAGES_ENTER.eixos = function (state, params) {
    if (params.eixo) { state.ui.eixo = params.eixo; state.ui.comp = params.comp || null; state.ui.tema = null; }
  };

  function eixoSelector(d, eixo) {
    return `<section class="card span-12 has-note eixo-bar">${note('M8')}
      <div class="line-tabs line-tabs-lg" role="group" aria-label="Eixo">
        ${d.eixos.map((e) => `<button data-set="eixo" data-val="${e.id}" data-reset="comp,tema" aria-pressed="${e.id === eixo.id}">${icon(e.icon, 'icon-20')}${e.nome}<span class="tab-num num">${f1(e.nota)}</span></button>`).join('')}
      </div>
      <p class="eixo-mede"><b>O que mede:</b> ${esc(eixo.mede)} <span class="muted">· ${eixo.comps.length} componentes</span></p>
    </section>`;
  }

  function cardNotaEixo(d, eixo) {
    const abaixo = eixo.comps.filter((c) => c.nota < c.brasil);
    const menor = eixo.comps.slice().sort((a, b) => a.nota - b.nota)[0];
    const frase = abaixo.length
      ? `<b>${abaixo.length} de ${eixo.comps.length}</b> componentes abaixo da média Brasil. O menor é <b>${esc(menor.nome)}</b> (${f1(menor.nota)}).`
      : `Todos os componentes estão na média Brasil ou acima. O menor é <b>${esc(menor.nome)}</b> (${f1(menor.nota)}).`;
    return `<section class="card card-fill">
      <div class="card-hd"><h2 class="ttl">Nota do eixo</h2>${info('nota-eixo')}</div>
      <div class="kpi-row">
        <div class="kpi kpi-lg num">${f1(eixo.nota)}</div>
        <div class="deltas">${delta(eixo.nota, eixo.ant, 'vs ' + (d.temAnterior ? d.ano - 1 : 'ano anterior'), {})}${delta(eixo.nota, eixo.brasil, 'vs Brasil')}</div>
      </div>
      ${scaleBar(eixo.nota, eixo.brasil)}
      <p class="reading">${frase}</p>
      <div class="legend-row">
        <div class="legend">${legendItem('var(--data)', 'Nota do eixo')}</div>
        <div class="legend"><span class="lg"><i class="line" style="background:var(--ref-brasil)"></i>Brasil <b class="num">${f1(eixo.brasil)}</b></span></div>
      </div>
    </section>`;
  }

  const PUB_ICON = { Estudantes: 'education', Professores: 'user--multiple', 'Equipe gestora': 'events', 'Coord. pedagógica': 'user--certification', CAF: 'currency' };

  function cardRespEixo(state, eixo) {
    const rs = DATA.respondentesEixo(state.f, eixo.id);
    return `<section class="card resp-eixo">
      <div class="card-hd"><h2 class="ttl">Quem respondeu este eixo</h2>${info('resp-eixo')}</div>
      <div class="donuts">
        ${rs.map((r) => `<div class="donut-tile">
          ${UI.donut(r.cob, PUB_ICON[r.p], { aria: `${r.p}: ${r.cob}% ${r.base}` })}
          <div class="donut-txt">
            <span class="donut-name">${r.p}</span>
            <b class="num">${f0(r.n)}</b>
            <span class="muted"><b class="num">${r.cob}%</b> ${r.base}</span>
            ${r.ok ? '' : `<span class="status low">${icon('warning--alt')}abaixo do mínimo</span>`}
          </div>
        </div>`).join('')}
      </div>
      <div class="legend-row"><div class="legend">${legendItem('var(--data)', 'Responderam')}${legendItem('#E0E0E0', 'Não responderam')}</div>
        <div class="legend"><span class="lg">O número em destaque é o total de respondentes</span></div></div>
    </section>`;
  }

  function matriz(state, d, eixo, compSel) {
    const val = {
      nome: (c) => c.nome, nota: (c) => c.nota,
      ano: (c) => (c.ant == null ? -99 : c.nota - c.ant), brasil: (c) => c.nota - c.brasil,
    };
    const dir = state.ui.sortDir === 'asc' ? 1 : -1;
    const rows = eixo.comps.slice().sort((a, b) => {
      const va = val[state.ui.sort](a), vb = val[state.ui.sort](b);
      return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * dir;
    });
    const th = (col, label, cls) => {
      const on = state.ui.sort === col;
      return `<th class="${cls || ''}"><button data-sort="${col}" aria-sort="${on ? (state.ui.sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}">${label}${on ? icon(state.ui.sortDir === 'asc' ? 'caret--up' : 'caret--down') : ''}</button></th>`;
    };
    const dcell = (v, ref, unitRef) => {
      if (ref == null) return '<td class="c-d muted" title="Sem ano anterior comparável: a série começa em 2024">Não comparável</td>';
      const dd = Math.round((v - ref) * 10) / 10;
      const cls = dd > 0 ? 'up' : dd < 0 ? 'down' : 'flat';
      return `<td class="c-d"><span class="delta ${cls}">${dd > 0 ? icon('caret--up') : dd < 0 ? icon('caret--down') : ''}${signed(dd)}</span></td>`;
    };
    return `<section class="card has-note">${note('M9')}
      <div class="card-hd"><h2 class="ttl">Componentes do eixo</h2><span class="spacer"></span>${tag('parcial')}${info('matriz-comp')}</div>
      <div class="table-wrap">
        <table class="matrix">
          <thead><tr>${th('nome', 'Componente')}${th('nota', 'Nota', 'c-bar')}${th('ano', 'vs ' + (d.temAnterior ? d.ano - 1 : 'ano ant.'), 'c-d')}${th('brasil', 'vs Brasil', 'c-d')}</tr></thead>
          <tbody>
          ${rows.map((c) => `<tr class="${compSel && c.nome === compSel.nome ? 'sel' : ''}" data-set="comp" data-val="${c.nome === (compSel && compSel.nome) ? '' : esc(c.nome)}" data-reset="tema" data-hover="comp" data-comp="${esc(c.nome)}" tabindex="0" aria-selected="${!!(compSel && c.nome === compSel.nome)}">
            <td class="c-nome">${esc(c.nome)}</td>
            <td class="c-bar"><div class="barcell"><span class="databar"><i style="width:${c.nota * 10}%"></i><b class="mk" style="left:${c.brasil * 10}%"></b></span><span class="num v">${f1(c.nota)}</span></div></td>
            ${dcell(c.nota, c.ant)}${dcell(c.nota, c.brasil)}
          </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="legend-row">
        <div class="legend">${legendItem('var(--data)', 'Nota do componente')}${legendItem('', 'Componente selecionado', 'sel')}</div>
        <div class="legend"><span class="lg"><i class="line" style="background:var(--ref-brasil)"></i>Média Brasil</span><span class="lg">Clique no título da coluna para ordenar</span></div>
      </div>
    </section>`;
  }

  /* Sem componente selecionado, os 2 cartões mostram o eixo inteiro: os 5 temas e as 3 perguntas
     de menor nota (no Power BI: Top N do visual, sem filtro cruzado). Com uma linha selecionada na
     matriz, o filtro cruzado restringe os 2 cartões ao componente. */
  function cardTemas(state, det, eixo) {
    const todos = !det;
    const fonte = todos
      ? eixo.comps.flatMap((c) => DATA.detalhe(state.f, c.nome).temas.map((t) => ({ ...t, comp: c.nome }))).sort((a, b) => a.nota - b.nota).slice(0, 5)
      : det.temas;
    const items = fonte.map((t) => ({ nome: t.nome, nota: t.nota, brasil: t.brasil, sel: !todos && state.ui.tema === t.nome }));
    return `<section class="card">
      <div class="card-hd"><h2 class="ttl">${todos ? 'Temas com menor nota no eixo' : `Temas de “${esc(det.comp)}”`}</h2>${info('temas')}</div>
      ${hbars(items, { width: 560, labelW: 260, autoLabel: true, aria: 'Nota por tema', onClick: todos ? null : 'tema', maxChars: 32, wrap: true })}
      <p class="reading">${todos ? 'Clique num componente na tabela para ver todos os temas dele.'
        : state.ui.tema ? `Filtrando as perguntas por <b>${esc(state.ui.tema)}</b>. Clique de novo no tema para tirar o filtro.` : 'Clique num tema para ver só as perguntas dele. Clique de novo na linha da tabela para voltar ao eixo inteiro.'}</p>
      <div class="legend-row">
        <div class="legend">${legendItem('var(--data)', 'Nota do tema')}</div>
        <div class="legend"><span class="lg"><i class="line" style="background:var(--ref-brasil)"></i>Média Brasil</span></div>
      </div>
    </section>`;
  }

  function cardPerguntas(state, det, eixo) {
    const todos = !det;
    const temas = todos
      ? eixo.comps.flatMap((c) => DATA.detalhe(state.f, c.nome).temas)
      : state.ui.tema ? det.temas.filter((t) => t.nome === state.ui.tema) : det.temas;
    const qs = temas.flatMap((t) => t.perguntas.map((p) => ({ ...p, tema: t.nome }))).sort((a, b) => a.nota - b.nota).slice(0, 3);
    const comp = todos ? eixo.comps[0].nome : det.comp;
    const href = `#/explorar?eixo=${eixo.id}&comp=${encodeURIComponent(comp)}${!todos && state.ui.tema ? '&tema=' + encodeURIComponent(state.ui.tema) : ''}`;
    const qHref = (q) => `#/explorar?eixo=${eixo.id}&comp=${encodeURIComponent(eixo.comps.find((c) => DATA.detalhe(state.f, c.nome).temas.some((t) => t.nome === q.tema)).nome)}&tema=${encodeURIComponent(q.tema)}&q=${encodeURIComponent(q.id)}`;
    return `<section class="card row-gap has-note">${note('M13')}
      <div class="card-hd"><h2 class="ttl">${todos ? 'Perguntas com menor nota no eixo' : 'Perguntas com menor nota'}</h2>${info('perguntas-menor')}</div>
      <ol class="q-list">
        ${qs.map((q) => `<li><a href="${qHref(q)}"><span class="q-txt">${esc(q.texto)}<small>${esc(q.tema)} · ${q.quem.join(', ')}</small></span><span class="kpi kpi-sm num">${f1(q.nota)}</span>${icon('arrow--right', 'go')}</a></li>`).join('')}
      </ol>
      <div class="card-ft"><span class="muted">${temas.reduce((a, t) => a + t.perguntas.length, 0)} perguntas ${todos ? 'no eixo' : state.ui.tema ? 'neste tema' : 'no componente'}</span>
        <a class="btn btn-secondary" href="${href}">Ver todas as perguntas${icon('arrow--right')}</a></div>
    </section>`;
  }

  window.HOVERS = window.HOVERS || {};
  window.HOVERS.comp = function (ds) {
    const st = APP.state, d = DATA.compute(st.f);
    const c = d.comps.find((x) => x.nome === ds.comp);
    const det = DATA.detalhe(st.f, ds.comp);
    const nPerg = det.temas.reduce((a, t) => a + t.perguntas.length, 0);
    const ts = det.temas.slice().sort((a, b) => b.nota - a.nota);
    return `<h4>${esc(c.nome)}</h4>
      <p>Nota <b>${f1(c.nota)}</b> · ${det.temas.length} temas · ${nPerg} perguntas</p>
      <p>Brasil ${f1(c.brasil)}${c.ant != null ? ` · ${d.ano - 1}: ${f1(c.ant)}` : ''}</p>
      <p>Melhor tema: ${esc(ts[0].nome)} (${f1(ts[0].nota)})<br>Pior tema: ${esc(ts[ts.length - 1].nome)} (${f1(ts[ts.length - 1].nota)})</p>
      <p class="caveat">${icon('warning--alt')}<span>Peso do componente na nota do eixo: a confirmar (está no dicionário, ainda sem acesso).</span></p>`;
  };

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.eixos = function (state) {
    const d = DATA.compute(state.f);
    const eixo = d.eixos.find((e) => e.id === state.ui.eixo) || d.eixos[0];
    const compSel = eixo.comps.find((c) => c.nome === state.ui.comp) || null;
    if (!compSel) state.ui.comp = null;
    const det = compSel ? DATA.detalhe(state.f, compSel.nome) : null;
    return `
      <div class="page-q"><h1>Onde está o problema?</h1><p>Escolha o eixo, leia os componentes e clique num deles para ver temas e perguntas.</p></div>
      <div class="grid">${eixoSelector(d, eixo)}</div>
      <div class="grid row-gap">
        <div class="span-3">${cardNotaEixo(d, eixo)}</div>
        <div class="span-9">${cardRespEixo(state, eixo)}</div>
      </div>
      <div class="grid row-gap">
        <div class="span-7">${matriz(state, d, eixo, compSel)}</div>
        <div class="span-5">${cardTemas(state, det, eixo)}${cardPerguntas(state, det, eixo)}</div>
      </div>`;
  };
})();
