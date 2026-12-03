/* P4 Comparar: "Quem priorizar?" (mudança M11). As listas por escola e por regional saem do
   Panorama e ganham página própria: matriz com mapa de calor (formatação condicional nativa),
   histograma (o Power BI não tem boxplot nativo) e busca. */
(function () {
  const { icon, f1, f0, info, note, tag, legendItem, esc } = UI;

  // Escala de semáforo (pedido de 2026-11-25): vermelho para nota baixa, amarelo no meio, verde para nota alta.
  // Tons claros para o número continuar legível. Os cortes são de leitura, não faixas oficiais (item 17 pendente).
  const SEMAFORO = ['#F4A7A0', '#F8C98E', '#FBE7A1', '#C9E7B4', '#8FD0A0'];
  const CORTES_NOTA = [6, 6.5, 7.5, 8]; // abaixo de 6 · 6 a 6,4 · 6,5 a 7,4 · 7,5 a 7,9 · 8 ou mais
  function corNota(v) {
    const i = CORTES_NOTA.filter((c) => v >= c).length;
    return { bg: SEMAFORO[i], fg: '#1E1A26' };
  }
  // Pela diferença ao Brasil: a mesma escala, com o amarelo na média Brasil
  const CORTES_DIF = [-0.5, -0.15, 0.15, 0.5];
  function corDif(dv) {
    const i = CORTES_DIF.filter((c) => dv >= c).length;
    return { bg: SEMAFORO[i], fg: '#1E1A26' };
  }

  window.PAGES_ENTER = window.PAGES_ENTER || {};
  window.PAGES_ENTER.comparar = function (state) {
    const u = state.ui;
    if (!u.cmpMode) { u.cmpMode = 'escolas'; u.cmpColor = 'nota'; u.cmpSort = 'geral'; u.cmpDir = 'asc'; u.cmpExpand = null; }
  };

  function celula(v, ref, modo, abaixo, cls) {
    cls = cls || '';
    if (abaixo) return `<td class="hm na ${cls}">·</td>`;
    const c = modo === 'nota' ? corNota(v) : corDif(v - ref);
    const extra = modo === 'brasil' ? `<small>${v - ref > 0 ? '+' : v - ref < 0 ? '−' : ''}${f1(Math.abs(v - ref))}</small>` : '';
    return `<td class="hm num ${cls}" style="background:${c.bg};color:${c.fg}">${f1(v)}${extra}</td>`;
  }

  /* Matriz com todos os componentes abertos (no Power BI: "expandir tudo um nível abaixo" na hierarquia
     de colunas). Cabeçalho em 2 níveis: o eixo em cima; embaixo, a nota do eixo (destacada) e os componentes.
     A coluna da escola fica parada ao rolar para o lado, como o cabeçalho de linha da matriz. */
  function matriz(state, d, rows) {
    const u = state.ui, esc_ = u.cmpMode === 'escolas';
    const ref = { geral: d.brasil, ...Object.fromEntries(d.eixos.map((e) => [e.id, e.brasil])), ...Object.fromEntries(d.comps.map((c) => [c.nome, c.brasil])) };
    const key = (r0) => (u.cmpSort === 'nome' ? (esc_ ? r0.nome : r0.regional) : u.cmpSort === 'geral' ? r0.geral : u.cmpSort === 'n' ? r0.nResp : (r0.eixos[u.cmpSort] ?? r0.comps[u.cmpSort]));
    const dir = u.cmpDir === 'asc' ? 1 : -1;
    rows = rows.slice().sort((a, b) => {
      if (a.abaixo !== b.abaixo) return a.abaixo ? 1 : -1;
      const va = key(a), vb = key(b);
      return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * dir;
    });
    const sortIc = (col) => (u.cmpSort === col ? icon(u.cmpDir === 'asc' ? 'caret--up' : 'caret--down') : '');
    const th = (col, label, cls, extra) => `<th class="${cls || ''}" ${extra || ''}><button data-cmpsort="${esc(col)}" aria-sort="${u.cmpSort === col ? (u.cmpDir === 'asc' ? 'ascending' : 'descending') : 'none'}">${label}${sortIc(col)}</button></th>`;
    const head1 = (esc_ ? th('nome', 'Escola', 'sticky-c', 'rowspan="2"') : th('nome', 'Regional', 'sticky-c', 'rowspan="2"') + '<th rowspan="2">Escolas</th>')
      + th('n', 'N resp.', '', 'rowspan="2"') + th('geral', 'Geral', 'hm-c geral-h', 'rowspan="2"')
      + d.eixos.map((e) => `<th class="grp-h" colspan="${e.comps.length + 1}">${icon(e.icon)}${esc(e.nome)}</th>`).join('');
    const head2 = d.eixos.map((e) => th(e.id, 'Nota do eixo', 'hm-c eixo-h') + e.comps.map((c) => th(c.nome, `<span class="hm-h">${esc(c.nome)}</span>`, 'hm-c comp-h')).join('')).join('');
    const body = rows.map((r0) => {
      const cells = d.eixos.map((e) => celula(r0.eixos[e.id], ref[e.id], u.cmpColor, r0.abaixo, 'eixo-c')
        + e.comps.map((c) => celula(r0.comps[c.nome], ref[c.nome], u.cmpColor, r0.abaixo, 'comp-c')).join('')).join('');
      const nome = esc_ ? `<td class="c-esc sticky-c"><b>${esc(r0.nome)}</b><small>INEP ${r0.inep} · ${esc(r0.regional)} · ${esc(r0.municipio)}</small></td>`
        : `<td class="c-esc sticky-c"><b>${esc(r0.regional)}</b> (${r0.uf})</td><td class="num">${r0.nEscolas}</td>`;
      const n = r0.abaixo ? `<td class="num low" title="Abaixo do mínimo de respostas: nota não exibida">${f0(r0.nResp)}</td>` : `<td class="num">${f0(r0.nResp)}</td>`;
      const nav = esc_ ? ` data-href="#/contexto-escola?inep=${r0.inep}" tabindex="0" title="Abrir o contexto desta escola"` : '';
      const search = esc_ ? `${r0.inep} ${r0.nome} ${r0.regional} ${r0.municipio}` : `${r0.regional} ${r0.uf}`;
      return `<tr data-search-row="${esc(search.toLowerCase())}"${nav} class="${(state.f.escola || []).includes(r0.inep) ? 'mine' : ''}">${nome}${n}${celula(r0.geral, d.brasil, u.cmpColor, r0.abaixo, 'geral-c')}${cells}</tr>`;
    }).join('');
    return `<div class="table-wrap hm-wrap"><table class="matrix hm-table hm-full">
      <thead><tr>${head1}</tr><tr>${head2}</tr></thead>
      <tbody>${body}</tbody></table></div>
      <p class="reading scroll-hint">${icon('arrow--right')}Role a tabela para o lado para ver todos os componentes. A coluna da ${esc_ ? 'escola' : 'regional'} fica fixa.</p>`;
  }

  function histograma(d, rows, mine, opts) {
    opts = opts || {};
    const vals = rows.filter((r0) => !r0.abaixo).map((r0) => r0.geral);
    if (!vals.length) return '<p class="reading">Nenhuma escola no recorte.</p>';
    const lo = Math.floor(Math.min(...vals) * 2) / 2, hi = Math.ceil(Math.max(...vals) * 2) / 2 || lo + .5;
    const bins = [];
    for (let b = lo; b < hi; b += .5) bins.push({ a: b, z: b + .5, n: 0, mine: false });
    rows.forEach((r0) => { if (r0.abaixo) return; const bi = bins.find((x) => r0.geral >= x.a && r0.geral < x.z) || bins[bins.length - 1]; bi.n++; if (mine.includes(r0.inep)) bi.mine = true; });
    const W = opts.w || 440, H = opts.h || 230, pl = 30, pb = 34, pt = 22, max = Math.max(...bins.map((x) => x.n));
    const bw = (W - pl - 10) / bins.length;
    const x = (v) => pl + ((v - lo) / (hi - lo)) * (W - pl - 10);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Escolas por faixa de nota">`;
    for (let g = 0; g <= max; g += Math.max(1, Math.ceil(max / 4))) {
      const y = H - pb - (g / max) * (H - pb - pt);
      s += `<line x1="${pl}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="#E0E0E0"/><text x="${pl - 6}" y="${y + 4}" text-anchor="end" font-size="12" fill="#525252">${g}</text>`;
    }
    bins.forEach((b0, i) => {
      const h = (b0.n / max) * (H - pb - pt), bx = pl + i * bw + 3, by = H - pb - h;
      s += `<rect x="${bx}" y="${by}" width="${bw - 6}" height="${h}" fill="${b0.mine ? '#FEF71C' : '#5B2BA8'}" ${b0.mine ? 'stroke="#1E1A26" stroke-width="1.5"' : ''}><title>${f1(b0.a)} a ${f1(b0.z)}: ${b0.n} escolas</title></rect>`;
      if (b0.n) s += `<text x="${bx + (bw - 6) / 2}" y="${by - 5}" text-anchor="middle" font-size="12" font-weight="600" fill="#1E1A26">${b0.n}</text>`;
      s += `<text x="${bx + (bw - 6) / 2}" y="${H - pb + 16}" text-anchor="middle" font-size="12" fill="#525252">${f1(b0.a)}</text>`;
    });
    const bx = x(Math.max(lo, Math.min(hi, d.brasil)));
    s += `<line x1="${bx}" x2="${bx}" y1="${pt - 8}" y2="${H - pb}" stroke="#0A7FA6" stroke-width="2" stroke-dasharray="5 4"/><text x="${bx + 4}" y="${pt - 10}" font-size="12" fill="#0A7FA6">Brasil ${f1(d.brasil)}</text>`;
    s += `<text x="${(W + pl) / 2}" y="${H - 2}" text-anchor="middle" font-size="12" fill="#525252">nota geral (faixas de 0,5)</text>`;
    return s + '</svg>';
  }

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.comparar = function (state) {
    const u = state.ui;
    if (!u.cmpMode) window.PAGES_ENTER.comparar(state);
    const d = DATA.compute({ ...state.f, escola: [] });
    const escolas = DATA.tabelaEscolas(state.f);
    const rows = u.cmpMode === 'escolas' ? escolas : DATA.tabelaRegionais(state.f);
    const mine = state.f.escola || [];
    const validas = escolas.filter((r0) => !r0.abaixo).sort((a, b) => a.geral - b.geral);
    const med = validas.length ? validas[Math.floor(validas.length / 2)] : null;
    const best = validas[validas.length - 1], worst = validas[0];
    const leg = u.cmpColor === 'nota'
      ? ['abaixo de 6', '6 a 6,4', '6,5 a 7,4', '7,5 a 7,9', '8 ou mais'].map((t, i) => legendItem(SEMAFORO[i], t)).join('')
      : ['0,5 ou mais abaixo', 'abaixo', 'na média Brasil', 'acima', '0,5 ou mais acima'].map((t, i) => legendItem(SEMAFORO[i], t)).join('');
    const faixa = best && worst ? `Notas de <b>${f1(worst.geral)}</b> (${esc(worst.nome)}) a <b>${f1(best.geral)}</b> (${esc(best.nome)}), com mediana <b>${f1(med.geral)}</b>.` : '';
    return `
      <div class="page-q"><h1>Quem priorizar?</h1><p>Compare escolas ou regionais lado a lado, com busca e cor por nota.</p></div>
      <div class="grid">
          <section class="card span-12">
            <div class="card-hd"><h2 class="ttl">Como as escolas se distribuem</h2><span class="spacer"></span>${tag('parcial')}${info('histograma')}</div>
            ${histograma(d, escolas, mine, { w: 1260, h: 230 })}
            <p class="reading">${faixa} <b>${validas.length} de ${escolas.length}</b> escolas acima do mínimo de respostas (${escolas.length ? Math.round(validas.length / escolas.length * 100) : 0}%); critérios em <a class="link" href="#/sobre-os-dados?sec=cobertura">Sobre os dados</a>.${mine.length ? '' : ' Escolha uma escola no filtro Escola para vê-la destacada.'}</p>
            <div class="legend-row"><div class="legend">${legendItem('var(--data)', 'Escolas')}${legendItem('#FEF71C', 'Sua escola')}</div>
              <div class="legend"><span class="lg"><i class="dash"></i>Média Brasil</span></div></div>
          </section>
      </div>
      <div class="grid row-gap">
        <section class="card span-12 has-note">${note('M11')}
          <div class="card-hd"><h2 class="ttl">${u.cmpMode === 'escolas' ? `${f0(rows.length)} escolas` : `${rows.length} regionais`} no recorte</h2><span class="spacer"></span>${info('matriz-comparar')}</div>
          <div class="cmp-tools">
        <div class="line-tabs cmp-mode" role="group" aria-label="Comparar">
          <button data-set="cmpMode" data-val="escolas" data-reset="cmpExpand" aria-pressed="${u.cmpMode === 'escolas'}">${icon('building')}Escolas</button>
          <button data-set="cmpMode" data-val="regionais" data-reset="cmpExpand" aria-pressed="${u.cmpMode === 'regionais'}">${icon('location')}Regionais</button>
        </div>
        <label class="search">${icon('search')}<input type="search" placeholder="${u.cmpMode === 'escolas' ? 'Buscar por nome, INEP, regional ou município' : 'Buscar regional'}" data-rowsearch aria-label="Buscar na tabela"></label>
        <div class="radio-group" role="radiogroup" aria-label="Cor da tabela">
          <span class="radio-lbl">Cor da tabela:</span>
          ${[['nota', 'pela nota'], ['brasil', 'pela diferença ao Brasil']].map(([v, l]) => `<button class="radio-opt" role="radio" data-set="cmpColor" data-val="${v}" aria-checked="${u.cmpColor === v}"><span class="radio ${u.cmpColor === v ? 'on' : ''}" aria-hidden="true">${u.cmpColor === v ? icon('checkmark') : ''}</span>${l}</button>`).join('')}
        </div>
        <button class="btn btn-primary" type="button" title="No Power BI: exportar dados do visual">Exportar para Excel${icon('download')}</button>
          </div>
          ${matriz(state, d, rows)}
          ${u.cmpMode === 'escolas' ? '<p class="reading">Clique numa escola para abrir o contexto dela. Para comparar estados do seu cluster, marque vários estados no filtro Estado.</p>' : ''}
          <div class="legend-row"><div class="legend">${leg}</div>
            <div class="legend"><span class="lg"><i class="line" style="background:var(--down)"></i>N em vermelho: abaixo do mínimo, nota oculta</span></div></div>
        </section>
          <section class="card span-12 phase2 phase2-slim note-block">
            <div class="card-hd"><h2 class="ttl">Coluna “Grupo”</h2><span class="spacer"></span><span class="phase-tag">Fase 2 · dado novo</span></div>
            <p class="reading">Escola de referência, escola crítica ou de perfil semelhante, derivada do microdado. Entra como coluna nesta tabela quando o agrupamento existir.</p>
          </section>
      </div>`;
  };

  /* Busca na tabela: filtra as linhas sem redesenhar a página */
  document.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-rowsearch]');
    if (!inp) return;
    const q = inp.value.trim().toLowerCase();
    document.querySelectorAll('[data-search-row]').forEach((tr) => { tr.style.display = !q || tr.dataset.searchRow.includes(q) ? '' : 'none'; });
  });
  /* Ordenação própria da P4 e drillthrough para a escola */
  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-cmpsort]');
    if (s) {
      e.stopPropagation();
      const u = APP.state.ui, c = s.dataset.cmpsort;
      if (u.cmpSort === c) u.cmpDir = u.cmpDir === 'asc' ? 'desc' : 'asc'; else { u.cmpSort = c; u.cmpDir = c === 'nome' ? 'asc' : 'desc'; }
      APP.render(); return;
    }
    const row = e.target.closest('tr[data-href]');
    if (row) location.hash = row.dataset.href;
  }, true);
})();
