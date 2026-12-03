/* Moldura comum (cabeçalho, abas, etapa, filtros), navegação por hash e estado da demo. */
(function () {
  const { icon, esc } = UI;

  const PAGES = [
    { id: 'visao-geral', nome: 'Visão Geral', tab: true },
    { id: 'eixos', nome: 'Eixos', tab: true },
    { id: 'nps', nome: 'NPS e Satisfação', tab: true },
    { id: 'comparar', nome: 'Comparar', tab: true },
    { id: 'evolucao', nome: 'Evolução', tab: true },
    { id: 'explorar', nome: 'Explorar perguntas', tab: true },
    { id: 'sobre-os-dados', nome: 'Sobre os dados', tab: true, noFilters: true },
    { id: 'contexto-escola', nome: 'Contexto da escola', tab: false },
  ];

  /* Seleção múltipla (decisão de 2026-11-24, ver escopo):
     múltipla: Estado, Regional, Município, Escola, Modalidade, Carga horária, Ano de implantação.
     única: Ano, Etapa e Comparar com (as comparações dependem de um ciclo e de uma etapa). */
  const MULTI = ['uf', 'regional', 'municipio', 'escola', 'modalidade', 'carga', 'implantacao'];
  const DEFAULT = { ano: '2025', uf: ['MT'], regional: [], municipio: [], escola: [], modalidade: [], carga: [], implantacao: [], etapa: 'EM Integral' };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const state = {
    f: clone(DEFAULT),
    page: 'visao-geral',
    params: {},
    ui: { mudouRef: 'ano', moreOpen: false, filtersOpen: false, openMenu: null, eixo: 'exec', comp: null, tema: null, sort: 'nota', sortDir: 'asc', stat: 'pct', publicos: [], expanded: [], pergunta: null },
  };
  try { if (localStorage.getItem('padi-notes') === '1') document.body.classList.add('show-notes'); } catch (e) { /* sem storage */ }

  /* ---------- Escopo em texto (subtítulo do cabeçalho) ---------- */
  const listar = (arr, max, plural) => (arr.length <= max ? arr.join(', ') : `${arr.length} ${plural}`);
  function scopeText(f) {
    const parts = [f.uf.length ? listar(f.uf, 4, 'estados') : 'Todos os estados'];
    if (f.escola.length === 1) {
      const s = DATA.ESCOLAS.find((x) => x.inep === f.escola[0]);
      parts.push(s ? `${s.nome} (INEP ${s.inep})` : 'escola');
    } else if (f.escola.length > 1) parts.push(`${f.escola.length} escolas`);
    else if (f.municipio.length) parts.push(listar(f.municipio, 2, 'municípios'));
    else if (f.regional.length) parts.push((f.regional.length === 1 ? 'Regional ' : 'Regionais ') + listar(f.regional, 2, 'regionais'));
    else parts.push('todas as regionais');
    return parts.join(' · ');
  }

  /* ---------- Opções dos filtros em cascata ---------- */
  function regionaisDe(f) {
    const ufs = f.uf.length ? f.uf : Object.keys(DATA.GEO);
    return ufs.flatMap((uf) => Object.keys(DATA.GEO[uf].regionais).map((r) => ({ uf, r })));
  }
  function municipiosDe(f) {
    return regionaisDe(f).filter((x) => !f.regional.length || f.regional.includes(x.r))
      .flatMap((x) => DATA.GEO[x.uf].regionais[x.r]);
  }
  function options(key) {
    const f = state.f, G = DATA.GEO;
    if (key === 'ano') return DATA.ANOS.slice().reverse().map((a) => [String(a), String(a)]);
    if (key === 'uf') return Object.entries(G).map(([k, v]) => [k, `${k} · ${v.nome}`]);
    if (key === 'regional') return regionaisDe(f).map((x) => [x.r, f.uf.length === 1 ? x.r : `${x.r} (${x.uf})`]);
    if (key === 'municipio') return municipiosDe(f).map((m) => [m, m]);
    if (key === 'escola') return DATA.escolasDoRecorte({ ...f, escola: [] }).map((s) => [s.inep, `${s.inep} · ${s.nome} · ${s.municipio}`]);
    if (key === 'modalidade') return [['Propedêutica', 'Propedêutica'], ['Técnica', 'Técnica']];
    if (key === 'carga') return [['7h', '7h'], ['9h', '9h']];
    if (key === 'implantacao') return [2017, 2018, 2019, 2020, 2021, 2022, 2023].map((a) => [String(a), String(a)]);
    if (key === 'comparar') return [['auto', 'Ano anterior (automático)']];
    return [];
  }
  /* Ao mudar um nível, os de baixo mantêm só o que continua válido */
  function podarCascata() {
    const f = state.f;
    const regs = regionaisDe(f).map((x) => x.r);
    f.regional = f.regional.filter((r) => regs.includes(r));
    const muns = municipiosDe(f);
    f.municipio = f.municipio.filter((m) => muns.includes(m));
    const escs = DATA.escolasDoRecorte({ ...f, escola: [] }).map((s) => s.inep);
    f.escola = f.escola.filter((e) => escs.includes(e));
  }

  const TODOS = { uf: 'Todos', regional: 'Todas', municipio: 'Todos', escola: 'Todas', modalidade: 'Todas', carga: 'Todas', implantacao: 'Todos' };
  function selectText(key, opts) {
    if (key === 'comparar') return opts[0][1];
    if (!MULTI.includes(key)) { const o = opts.find((x) => x[0] === state.f[key]); return o ? o[1] : ''; }
    const sel = state.f[key];
    if (!sel.length) return TODOS[key];
    if (sel.length === 1) { const o = opts.find((x) => x[0] === sel[0]); return o ? (key === 'escola' ? o[1].split(' · ')[1] : o[1].split(' · ')[0]) : sel[0]; }
    if (key === 'uf' && sel.length <= 4) return sel.join(', ');
    return `${sel.length} selecionados`;
  }

  function selectField(key, label, wide) {
    const opts = options(key);
    const multi = MULTI.includes(key);
    const open = state.ui.openMenu === key;
    const sel = multi ? state.f[key] : [key === 'comparar' ? 'auto' : state.f[key]];
    let menu = '';
    if (open) {
      const items = opts.map((o) => {
        const on = sel.includes(o[0]);
        return multi
          ? `<button role="option" class="opt-multi" data-opt="${key}" data-val="${esc(o[0])}" aria-selected="${on}"><span class="cbx" aria-hidden="true">${on ? icon('checkmark') : ''}</span><span>${esc(o[1])}</span></button>`
          : `<button role="option" data-opt="${key}" data-val="${esc(o[0])}" aria-selected="${on}">${esc(o[1])}${on ? icon('checkmark') : ''}</button>`;
      }).join('');
      menu = `<div class="menu ${multi ? 'multi' : ''}" role="listbox" ${multi ? 'aria-multiselectable="true"' : ''}>
        ${key === 'escola' ? `<div class="menu-search">${icon('search')}<input type="search" placeholder="Buscar por nome ou INEP" data-search="${key}" aria-label="Buscar escola"></div>` : ''}
        ${multi ? `<button role="option" class="opt-multi opt-all" data-all="${key}" aria-selected="${!sel.length}"><span class="cbx" aria-hidden="true">${!sel.length ? icon('checkmark') : ''}</span><span>${TODOS[key]}</span></button>` : ''}
        <div class="menu-list">${items || '<p class="menu-empty">Nenhuma opção no recorte</p>'}</div>
      </div>`;
    }
    return `<div class="field"><label id="lb-${key}">${label}${multi ? '<span class="multi-hint">múltipla</span>' : ''}</label>
      <button class="select ${wide ? 'wide' : ''}" data-select="${key}" aria-haspopup="listbox" aria-expanded="${open}" aria-labelledby="lb-${key}">
        <span class="sel-txt">${esc(selectText(key, opts))}</span>${icon('chevron--down')}</button>
      ${menu}
    </div>`;
  }

  /* Quantos filtros estão diferentes do padrão (aparece no botão Filtros quando a faixa está fechada) */
  function filtrosAtivos() {
    const f = state.f;
    let n = f.ano !== DEFAULT.ano ? 1 : 0;
    MULTI.forEach((k) => { if (JSON.stringify(f[k]) !== JSON.stringify(DEFAULT[k])) n++; });
    return n;
  }

  /* ---------- Moldura ---------- */
  function header() {
    const p = state.page;
    const tabs = PAGES.filter((x) => x.tab).map((x) =>
      `<a class="tab" href="#/${x.id}" ${x.id === p ? 'aria-current="page"' : ''}>${x.nome}</a>`).join('');
    return `<header class="hdr">${UI.note('M1')}
      <div class="brand-stripe" aria-hidden="true"><span style="background:var(--brand-magenta)"></span><span style="background:var(--brand-roxo)"></span><span style="background:var(--brand-ciano)"></span><span style="background:var(--brand-amarelo)"></span><span style="background:var(--brand-menta)"></span></div>
      <div class="hdr-main">
        <div class="logo" aria-label="PADI">#PADI</div>
        <div class="hdr-titles">
          <div class="hdr-title">Pesquisa de Acompanhamento e Desenvolvimento do Integral</div>
          <div class="hdr-sub">${icon('location')}<span>${esc(scopeText(state.f))}</span><span class="sep">|</span><span>ciclo ${state.f.ano}</span><span class="sep">|</span><span>atualizado em ${DATA.atualizadoEm}</span></div>
        </div>
        <div class="switch" role="group" aria-label="Etapa">${DATA.ETAPAS.map((e) => `<button data-etapa="${e}" aria-pressed="${state.f.etapa === e}">${e}</button>`).join('')}</div>
      </div>
      <nav class="hdr-nav" aria-label="Páginas do relatório">
        <div class="tabs">${tabs}</div>
      </nav>
    </header>`;
  }

  function filters() {
    const more = state.ui.moreOpen;
    return `<div class="filters" style="position:relative">${UI.note('M2')}
      ${selectField('ano', 'Ano')}
      ${selectField('uf', 'Estado')}
      ${selectField('regional', 'Regional')}
      ${selectField('municipio', 'Município')}
      ${selectField('escola', 'Escola', true)}
      <button class="btn btn-secondary" data-act="more" aria-expanded="${more}">Mais filtros${icon('chevron--down')}</button>
      <span class="filters-gap" aria-hidden="true"></span>
      <button class="btn btn-ghost" data-act="clear">${icon('filter--remove')}Limpar filtros</button>
      ${more ? `<div class="more-panel" role="region" aria-label="Mais filtros">
        ${selectField('modalidade', 'Modalidade')}${selectField('carga', 'Carga horária')}${selectField('implantacao', 'Ano de implantação')}${selectField('comparar', 'Comparar com', true)}
        <button class="btn btn-ghost" data-act="more">${icon('close')}Fechar</button></div>` : ''}
    </div>`;
  }

  function render() {
    UI.closeTip();
    const page = PAGES.find((x) => x.id === state.page) || PAGES[0];
    const renderer = (window.PAGES_RENDER || {})[page.id];
    const showFilters = page.tab && !page.noFilters; // filtros sempre visíveis (decisão de 2026-11-25)
    const body = renderer ? renderer(state) : placeholder(page);
    document.getElementById('canvas').innerHTML = header() + (showFilters ? filters() : '') + `<main class="page">${body}</main>`;
    document.title = `${page.nome} · PADI · protótipo`;
  }

  function placeholder(page) {
    const extra = page.id === 'eixos' && state.params.eixo
      ? `<p>Chegou aqui pelo botão <b>Ver eixo</b>: a página abriria já em <b>${esc((DATA.EIXOS.find((e) => e.id === state.params.eixo) || {}).nome || '')}</b>.</p>` : '';
    return `<div class="placeholder">${icon('view', 'icon-24')}<h2>${page.nome}</h2>
      <p>Esta página entra depois da aprovação da Visão Geral.</p>${extra}
      <a class="btn btn-ghost" href="#/visao-geral">Voltar para a Visão Geral${icon('arrow--right')}</a></div>`;
  }

  /* ---------- Navegação ---------- */
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    state.page = PAGES.some((p) => p.id === path) ? path : 'visao-geral';
    state.params = Object.fromEntries(new URLSearchParams(qs || ''));
    const enter = (window.PAGES_ENTER || {})[state.page];
    if (enter) enter(state, state.params);
    state.ui.openMenu = null; state.ui.moreOpen = false;
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  /* ---------- Eventos ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target;
    const sel = t.closest('[data-select]');
    if (sel) { const k = sel.dataset.select; state.ui.openMenu = state.ui.openMenu === k ? null : k; render(); return; }
    const all = t.closest('[data-all]');
    if (all) { state.f[all.dataset.all] = []; podarCascata(); render(); return; }
    const opt = t.closest('[data-opt]');
    if (opt) {
      const k = opt.dataset.opt, v = opt.dataset.val;
      if (MULTI.includes(k)) {
        const arr = state.f[k];
        state.f[k] = arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
        podarCascata(); render(); return; // o menu continua aberto para marcar mais itens
      }
      if (k !== 'comparar') state.f[k] = v;
      state.ui.openMenu = null; render(); return;
    }
    if (t.closest('.menu-search')) return;
    const et = t.closest('[data-etapa]');
    if (et) { state.f.etapa = et.dataset.etapa; render(); return; }
    /* Ações genéricas das páginas: data-set grava um valor; data-toggle liga e desliga um item numa lista */
    const tog = t.closest('[data-toggle]');
    if (tog) {
      const k = tog.dataset.toggle, v = tog.dataset.val, arr = state.ui[k];
      state.ui[k] = arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
      render(); return;
    }
    const setb = t.closest('[data-set]');
    if (setb) {
      state.ui[setb.dataset.set] = setb.dataset.val === '' ? null : setb.dataset.val;
      (setb.dataset.reset || '').split(',').filter(Boolean).forEach((k) => { state.ui[k] = Array.isArray(state.ui[k]) ? [] : null; });
      render(); return;
    }
    const srt = t.closest('[data-sort]');
    if (srt) {
      const c = srt.dataset.sort;
      if (state.ui.sort === c) state.ui.sortDir = state.ui.sortDir === 'desc' ? 'asc' : 'desc';
      else { state.ui.sort = c; state.ui.sortDir = c === 'nome' ? 'asc' : 'desc'; }
      render(); return;
    }
    const act = t.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'more') { state.ui.moreOpen = !state.ui.moreOpen; state.ui.openMenu = null; }
      if (a === 'clear') { state.f = { ...clone(DEFAULT), etapa: state.f.etapa }; state.ui.moreOpen = false; }
      if (a === 'mudou') state.ui.mudouRef = act.dataset.val;
      render(); return;
    }
    if (state.ui.openMenu && !t.closest('.menu')) { state.ui.openMenu = null; render(); }
  });

  /* Barra do protótipo: anotações da proposta */
  const tg = document.getElementById('toggle-notes');
  function syncToggle() {
    const on = document.body.classList.contains('show-notes');
    tg.setAttribute('aria-pressed', on);
    tg.innerHTML = icon(on ? 'view' : 'view--off') + (on ? 'Anotações da proposta: visíveis' : 'Anotações da proposta: ocultas');
  }
  tg.addEventListener('click', () => {
    document.body.classList.toggle('show-notes');
    try { localStorage.setItem('padi-notes', document.body.classList.contains('show-notes') ? '1' : '0'); } catch (e) { /* sem storage */ }
    syncToggle();
  });
  syncToggle();

  /* Escala o canvas de 1366 px quando a janela é mais estreita */
  function fit() {
    const c = document.getElementById('canvas');
    const z = Math.min(1, (window.innerWidth - 16) / 1366);
    c.style.zoom = z < 1 ? z.toFixed(3) : '';
  }
  window.addEventListener('resize', fit);

  /* Busca dentro do menu de escolas: filtra a lista sem redesenhar a página */
  document.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-search]');
    if (!inp) return;
    const q = inp.value.trim().toLowerCase();
    inp.closest('.menu').querySelectorAll('.menu-list [data-opt]').forEach((b) => {
      b.style.display = !q || b.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });
  fit();

  window.APP = { state, render };
  route();
})();
