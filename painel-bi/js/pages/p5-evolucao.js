/* P5 Evolução: "Estamos melhorando?" (mudança M12). Série de 2024 em diante numa página só,
   sem trocar o filtro de ano. Dado parcial: aviso de qualidade sempre visível. */
(function () {
  const { icon, f1, signed, info, note, tag, legendItem, esc } = UI;

  window.PAGES_ENTER = window.PAGES_ENTER || {};
  window.PAGES_ENTER.evolucao = function (state) {
    const u = state.ui;
    if (!u.evoEixo) { u.evoEixo = 'geral'; u.evoComp = null; u.evoMesmas = 'nao'; u.evoEstado = 'nao'; }
  };

  function lineChart(series, opts) {
    const W = opts.w || 760, H = opts.h || 300, pl = 44, pr = 120, pt = 24, pb = 36;
    const all = series.flatMap((s) => s.pts.map((p) => p.v));
    const lo = Math.max(0, Math.floor(Math.min(...all) - .6)), hi = Math.min(10, Math.ceil(Math.max(...all) + .6));
    const xs = series[0].pts.map((p) => p.ano);
    const x = (i) => pl + (i * (W - pl - pr)) / (xs.length - 1);
    const y = (v) => H - pb - ((v - lo) / (hi - lo)) * (H - pb - pt);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria || '')}">`;
    for (let g = lo; g <= hi; g += hi - lo > 4 ? 1 : .5) {
      s += `<line x1="${pl}" x2="${W - pr}" y1="${y(g)}" y2="${y(g)}" stroke="#E0E0E0"/><text x="${pl - 8}" y="${y(g) + 4}" text-anchor="end" font-size="13" fill="#525252">${f1(g)}</text>`;
    }
    xs.forEach((a, i) => { s += `<text x="${x(i)}" y="${H - 10}" text-anchor="middle" font-size="14" font-weight="600" fill="#1E1A26">${a}</text>`; });
    // rótulos de fim de linha sem sobreposição: afasta os que ficam a menos de 18 px
    const ends = series.map((sr) => ({ sr, y: y(sr.pts[sr.pts.length - 1].v) + 5 })).sort((a, b) => a.y - b.y);
    for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 18) ends[k].y = ends[k - 1].y + 18;
    const endY = (sr) => ends.find((e) => e.sr === sr).y;
    series.forEach((sr) => {
      const pts = sr.pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
      s += `<polyline points="${pts}" fill="none" stroke="${sr.color}" stroke-width="${sr.main ? 3 : 2}" ${sr.dash ? 'stroke-dasharray="7 5"' : ''}/>`;
      sr.pts.forEach((p, i) => {
        s += `<circle cx="${x(i)}" cy="${y(p.v)}" r="${sr.main ? 6 : 4}" fill="${sr.main ? sr.color : '#fff'}" stroke="${sr.color}" stroke-width="2"><title>${sr.nome} ${p.ano}: ${f1(p.v)}</title></circle>`;
        if (sr.main) { const ref = series[1] && series[1].pts[i] ? series[1].pts[i].v : -1; const below = p.v < ref; // rótulo do lado oposto à linha do Brasil
          const ax = i === 0 ? 'start' : i === xs.length - 1 ? 'end' : 'middle'; // rótulos das pontas não batem no eixo
          s += `<text x="${x(i) + (i === 0 ? 6 : i === xs.length - 1 ? -6 : 0)}" y="${y(p.v) + (below ? 24 : -14)}" text-anchor="${ax}" font-size="15" font-weight="700" fill="${sr.color}">${f1(p.v)}</text>`; }
      });
      const last = sr.pts[sr.pts.length - 1];
      const ly = endY(sr, y);
      s += `<text x="${x(xs.length - 1) + 12}" y="${ly}" font-size="13" fill="${sr.color}" font-weight="${sr.main ? 700 : 400}">${esc(sr.nome)} ${f1(last.v)}</text>`;
    });
    return s + '</svg>';
  }

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.evolucao = function (state) {
    const u = state.ui;
    if (!u.evoEixo) window.PAGES_ENTER.evolucao(state);
    const d = DATA.compute(state.f);
    const mesmas = u.evoMesmas === 'sim';
    const eixo = d.eixos.find((e) => e.id === u.evoEixo);
    const comp = eixo && u.evoComp ? eixo.comps.find((c) => c.nome === u.evoComp) : null;
    const ind = comp ? { tipo: 'comp', id: comp.nome } : eixo ? { tipo: 'eixo', id: eixo.id } : { tipo: 'geral' };
    const nomeInd = comp ? comp.nome : eixo ? eixo.nome : 'Nota geral';
    const serie = DATA.serieIndicador(state.f, ind, mesmas);
    const series = [{ nome: 'Recorte', color: '#5B2BA8', main: true, pts: serie.map((p) => ({ ano: p.ano, v: p.v })) },
      { nome: 'Brasil', color: '#0A7FA6', dash: true, pts: serie.map((p) => ({ ano: p.ano, v: p.brasil })) }];
    const temSub = (state.f.regional.length || state.f.municipio.length || state.f.escola.length) && state.f.uf.length === 1;
    if (u.evoEstado === 'sim' && temSub) {
      const se = DATA.serieIndicador({ ...state.f, regional: [], municipio: [], escola: [] }, ind, mesmas);
      series.push({ nome: 'Estado', color: '#8D8D8D', pts: se.map((p) => ({ ano: p.ano, v: p.v })) });
    }
    const first = serie[0].v, last = serie[serie.length - 1].v;
    const frase = `${esc(nomeInd)} ${last > first ? 'subiu' : last < first ? 'caiu' : 'ficou igual'}${last !== first ? ` <b>${f1(Math.abs(last - first))}</b>` : ''} de ${serie[0].ano} a ${serie[serie.length - 1].ano}. Em ${serie[serie.length - 1].ano}, ${last >= serie[serie.length - 1].brasil ? 'está na média Brasil ou acima' : 'está abaixo da média Brasil'}.`;
    const dcell = (v) => `<span class="delta ${v > 0 ? 'up' : v < 0 ? 'down' : 'flat'}">${v > 0 ? icon('caret--up') : v < 0 ? icon('caret--down') : ''}${signed(v)}</span>`;

    /* Cartões selecionáveis: nota geral e os 4 eixos. Substituem as abas de indicador e as miniaturas. */
    const opcoes = [{ id: 'geral', nome: 'Nota geral', icon: 'dashboard', s: DATA.serieIndicador(state.f, { tipo: 'geral' }, mesmas) },
      ...d.eixos.map((e) => ({ id: e.id, nome: e.nome, icon: e.icon, s: DATA.serieIndicador(state.f, { tipo: 'eixo', id: e.id }, mesmas) }))];
    const atual = eixo ? eixo.id : 'geral';
    const cards = opcoes.map((o) => {
      const sel = o.id === atual, v0 = o.s[0].v, v2 = o.s[o.s.length - 1].v;
      return `<button class="card nps-card evo-card ${sel ? 'sel' : ''}" data-set="evoEixo" data-val="${o.id}" data-reset="evoComp" aria-pressed="${sel}">
        <div class="card-hd"><h2 class="ttl">${icon(o.icon, 'icon-20')}${esc(o.nome)}</h2><span class="radio ${sel ? 'on' : ''}" aria-hidden="true">${sel ? icon('checkmark') : ''}</span></div>
        <div class="evo-card-v"><b class="num">${f1(v2)}</b>${dcell(Math.round((v2 - v0) * 10) / 10)}<span class="muted">desde ${o.s[0].ano}</span></div>
      </button>`;
    }).join('');

    /* Tabela: com a nota geral, detalha os eixos (só leitura, a escolha é pelos cartões);
       com um eixo, lista os componentes e o clique na linha escolhe o componente do gráfico. */
    const linhas = eixo ? eixo.comps.map((c) => ({ nome: c.nome, s: DATA.serieIndicador(state.f, { tipo: 'comp', id: c.nome }, mesmas), comp: c.nome }))
      : d.eixos.map((e) => ({ nome: e.nome, s: DATA.serieIndicador(state.f, { tipo: 'eixo', id: e.id }, mesmas) }));

    return `
      <div class="page-q"><h1>Estamos melhorando?</h1><p>Escolha a nota geral ou um eixo e veja os anos lado a lado, contra o Brasil.</p></div>
      <div class="evo-cards has-note-wrap" role="group" aria-label="Indicador">${note('M12')}${cards}</div>
      <section class="card row-gap">
        <div class="card-hd"><h2 class="ttl">${esc(nomeInd)} ao longo dos ciclos</h2>
          <span class="spacer"></span>
          <div class="evo-opts">
            <button class="opt-multi check" data-set="evoMesmas" data-val="${mesmas ? 'nao' : 'sim'}" aria-pressed="${mesmas}"><span class="cbx" aria-hidden="true">${mesmas ? icon('checkmark') : ''}</span>Só as mesmas escolas em todos os anos</button>
            <button class="opt-multi check" data-set="evoEstado" data-val="${u.evoEstado === 'sim' ? 'nao' : 'sim'}" aria-pressed="${u.evoEstado === 'sim'}" ${temSub ? '' : 'disabled title="Escolha uma regional, município ou escola para comparar com o estado"'}><span class="cbx" aria-hidden="true">${u.evoEstado === 'sim' && temSub ? icon('checkmark') : ''}</span>Mostrar o estado inteiro</button>
          </div>${info('evolucao')}</div>
        ${lineChart(series, { w: 1260, h: 300, aria: 'Série de ' + nomeInd })}
        <p class="reading">${frase}${mesmas ? ' Comparando só as escolas que responderam em todos os anos.' : ''}${comp ? ` Clique de novo em <b>${esc(comp.nome)}</b> na tabela para voltar ao eixo inteiro.` : ''}</p>
        <div class="legend-row"><div class="legend">${legendItem('var(--data)', 'Recorte escolhido')}${series[2] ? legendItem('#8D8D8D', 'Estado inteiro') : ''}</div>
          <div class="legend"><span class="lg"><i class="dash"></i>Média Brasil</span></div></div>
      </section>
      <section class="card row-gap">
        <div class="card-hd"><h2 class="ttl">${eixo ? `Componentes de ${esc(eixo.nome)}` : 'Detalhe por eixo'}</h2></div>
        ${eixo ? '<p class="reading sel-hint">' + icon('information') + 'Clique num componente para vê-lo no gráfico.</p>' : ''}
        <table class="matrix evo-table">
          <thead><tr><th>${eixo ? 'Componente' : 'Eixo'}</th>${DATA.ANOS.map((a) => `<th class="num">${a}</th>`).join('')}<th>Δ ${DATA.ANOS[0]} → ${DATA.ANOS[DATA.ANOS.length - 1]}</th><th>vs Brasil ${DATA.ANOS[DATA.ANOS.length - 1]}</th></tr></thead>
          <tbody>${linhas.map((l) => {
            const fim = l.s[l.s.length - 1], v0 = l.s[0].v, v2 = fim.v, b = fim.brasil;
            const sel = comp && comp.nome === l.comp;
            const attrs = l.comp ? `data-set="evoComp" data-val="${sel ? '' : esc(l.comp)}"` : '';
            return `<tr ${attrs} class="${sel ? 'sel' : ''}"><td class="c-nome">${esc(l.nome)}</td>${l.s.map((p) => `<td class="num">${f1(p.v)}</td>`).join('')}
              <td>${dcell(Math.round((v2 - v0) * 10) / 10)}</td><td>${dcell(Math.round((v2 - b) * 10) / 10)}</td></tr>`;
          }).join('')}</tbody>
        </table>
      </section>`;
  };
})();
