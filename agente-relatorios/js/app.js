/* Moldura (cabeçalho e abas), navegação por hash, fila de relatórios simulada e download. */
(function () {
  const E = window.ENGINE;
  const { icon, esc } = UI;
  const PAGES = [
    { id: 'novo', nome: 'Novo relatório', curto: 'Novo', ic: 'chat' },
    { id: 'relatorios', nome: 'Meus relatórios', curto: 'Relatórios', ic: 'document' },
    { id: 'bases', nome: 'Bases disponíveis', curto: 'Bases', ic: 'data--base' },
  ];
  const KEY = 'agente-relatorios-v2b'; // v2b: cada relatório guarda `versoes` (a chave antiga não tinha); quem tinha dados antigos recomeça da fila inicial

  /* ---------- Fila de relatórios (fica no navegador para a demo sobreviver a um recarregar) ---------- */
  function seed() {
    const r = E.clone(DATA.SEED);
    r.forEach((x) => { if (x.status === 'processando') x.inicio = Date.now() - 6000; });
    return r;
  }
  /* ?reset na URL volta a fila ao estado inicial (substitui o antigo botão "Reiniciar demo") */
  if (new URLSearchParams(location.search).has('reset')) {
    try { localStorage.removeItem(KEY); } catch (e) { /* sem storage */ }
    history.replaceState(null, '', location.pathname + location.hash);
  }
  /* ---------- Versões do relatório (B1) e data das bases (B3) ----------
     SIMULAÇÃO FICTÍCIA: guardar versões, a data de cada base e detectar "dados mais novos" depende de confirmação do time técnico.
     r.versoes = [{ n, geradoEm, pedidoPor, bases: [{ id, nome, atualizada }], linhas }]; a atual é a última. */
  const brDate = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || ''); return m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : 0; };
  const baseAtual = (id) => (DATA.BASES.find((b) => b.id === id) || {}).atualizada || '';
  function snapBases(spec, datas) {
    return E.bases(spec).map((b) => ({ id: b.id, nome: b.label, atualizada: (datas && datas[b.id]) || baseAtual(b.id) }));
  }
  function novaVersao(r, n, geradoEm, datas) {
    return { n, geradoEm, pedidoPor: DATA.usuario.nome, bases: snapBases(r.spec, datas), linhas: E.columns(r.spec).rows };
  }
  /* Migração ao carregar: relatório pronto sem `versoes` ganha a V1 derivada dos campos atuais; versões do SEED (com `datas`) viram o formato final */
  function ensureVersoes(r) {
    if (r.status === 'rascunho') return;
    r.versoes = r.versoes || [];
    if (!r.versoes.length && r.geradoEm) r.versoes.push({ n: 1, geradoEm: r.geradoEm });
    r.versoes = r.versoes.map((v) => (v.bases && v.linhas != null ? v : Object.assign(novaVersao(r, v.n, v.geradoEm, v.datas), { pedidoPor: v.pedidoPor || DATA.usuario.nome })));
  }
  const ultima = (r) => (r.versoes || [])[(r.versoes || []).length - 1] || null;
  /* Bases que mudaram depois da geração da versão atual: [{ nome, em }] */
  function basesNovas(r) {
    const v = ultima(r), out = [], vistos = {};
    if (!v || r.status === 'rascunho') return out;
    v.bases.forEach((b) => {
      const cur = baseAtual(b.id);
      if (!vistos[b.id] && cur && brDate(cur) > brDate(b.atualizada)) { vistos[b.id] = 1; out.push({ nome: b.nome, em: cur }); }
    });
    return out;
  }
  function addVersao(r) {
    r.versoes = r.versoes || [];
    const now = new Date().toISOString();
    r.versoes.push(novaVersao(r, r.versoes.length + 1, now));
    r.geradoEm = now;
  }

  function load() { try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  const store = { reports: ((load() || {}).reports) || seed() };
  store.reports.forEach((r) => { E.normalize(r.spec); ensureVersoes(r); });
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ reports: store.reports })); } catch (e) { /* sem storage */ } }
  const find = (id) => store.reports.find((r) => r.id === id);

  const state = {
    page: 'novo', params: {}, chat: null, modal: null, unseen: 0,
    reps: { q: '', filtro: 'todos', open: [], newId: null, tabs: {} },
  };

  function clean(spec) { const s = E.clone(spec); delete s._amb; delete s._ambFoco; delete s._touched; s._assumed = []; return E.normalize(s); }

  /* Título do card. Rascunho incompleto ainda não tem o que medir: usa o primeiro pedido escrito. */
  function titleOf(r) {
    if (r.status !== 'rascunho') return E.title(r.spec);
    const s = r.spec;
    if (s.medida) return E.title(s).split(' · ').filter(Boolean).join(' · ');
    const first = ((r.chat || {}).msgs || []).find((m) => m.role === 'user');
    if (!first) return 'Rascunho sem título';
    return first.text.length > 70 ? first.text.slice(0, 68).trim() + '…' : first.text;
  }

  /* Confirmação do pedido: tela de processando e entrada na fila.
     Vindo de um rascunho, o próprio card do rascunho vira o relatório (não sobra cópia na lista). */
  function submit(spec, draftId) {
    const now = Date.now();
    const d = draftId && find(draftId);
    if (d && d.status === 'rascunho') store.reports.splice(store.reports.indexOf(d), 1);
    const r = { id: d && d.status === 'rascunho' ? d.id : 'r' + now, criadoEm: new Date(now).toISOString(), status: 'processando', fav: false, inicio: now + 2600, duracao: 32000, spec: clean(spec), geradoEm: null, versoes: [] };
    store.reports.unshift(r); save();
    state.modal = { kind: 'proc', step: 0, id: r.id };
    render();
    [700, 1500, 2400].forEach((ms, i) => setTimeout(() => { if (state.modal && state.modal.id === r.id) { state.modal.step = i + 1; render(); } }, ms));
  }

  /* Aviso de que o pedido que estava em andamento ficou guardado, com atalho para o card dele */
  /* Salvar como rascunho: modal curta "Salvando rascunho" e, em seguida, Meus relatórios com o card destacado */
  function draftCreated(id) {
    state.modal = { kind: 'draft', id };
    render();
    setTimeout(() => {
      if (!state.modal || state.modal.kind !== 'draft') return;
      state.modal = null; state.chat = NOVO.fresh();
      verRascunho(id);
    }, 1400);
  }
  function verRascunho(id) {
    const st = state.reps;
    st.filtro = 'todos'; st.q = ''; st.newId = id; st.scrollTo = id;
    if (location.hash === '#/relatorios') render(); else location.hash = '#/relatorios';
  }

  /* Abrir um rascunho ou criar a partir de um relatório leva a Novo relatório.
     Sem salvamento automático: o pedido em andamento só fica guardado se a pessoa criou o rascunho. */
  function openInNovo(kind, id) {
    const c = state.chat;
    const same = kind === 'draft' && c && c.draftId === id && !c.sent;
    goNovo(kind, id, same);
  }
  function goNovo(kind, id, same) {
    state.modal = null;
    if (!same) { if (kind === 'draft') NOVO.resume(find(id)); else NOVO.startFrom(find(id)); }
    if (location.hash === '#/novo') render(); else location.hash = '#/novo';
  }

  /* Clicar na aba "Novo relatório" estando nela: começa um pedido novo.
     Vindo de outra tela, o hash muda e nada é zerado. */
  document.addEventListener('click', (e) => {
    const tab = e.target.closest && e.target.closest('.hdr-nav a.tab[href="#/novo"]');
    if (!tab || state.page !== 'novo' || state.modal) return;
    e.preventDefault();
    const c = state.chat;
    if (!c || !c.msgs.length) return;
    state.chat = NOVO.fresh();
    render();
    window.scrollTo(0, 0);
  });

  /* Excluir: rascunho ou relatório pronto. Some da lista e do navegador, sem lixeira. */
  function removeReport(id) {
    const r = find(id);
    const draft = r.status === 'rascunho';
    store.reports.splice(store.reports.indexOf(r), 1); save();
    NOVO.forgetDraft(id); // aberto em Novo relatório: não recria o rascunho excluído até o pedido mudar
    state.reps.open = state.reps.open.filter((x) => x !== id);
    state.modal = null; render();
    UI.toast(`<b>${draft ? 'Rascunho excluído' : 'Relatório excluído'}</b>${esc(titleOf(r))}`);
  }

  function reprocess(id) {
    const r = find(id);
    r.status = 'processando'; r.inicio = Date.now(); r.duracao = 22000; delete r.qualidade; // ao terminar entra a próxima versão; a anterior continua guardada
    save(); state.modal = null; state.reps.newId = null; render();
    UI.toast(`<b>Gerando uma nova versão</b>${esc(E.title(r.spec))}`);
  }

  /* Avança a fila a cada meio segundo */
  setInterval(() => {
    const done = [];
    store.reports.forEach((r) => {
      if (r.status !== 'processando' || Date.now() < r.inicio + r.duracao) return;
      r.status = 'concluido'; r._just = true; setTimeout(() => { delete r._just; }, 2500);
      addVersao(r);
      done.push(r);
    });
    if (done.length) {
      save();
      if (state.page === 'relatorios') PAGES_RENDER.relatorios.renderList(); else state.unseen += done.length;
      updateNav();
      const r = done[0];
      UI.toast(`<b>Relatório pronto</b>${esc(E.title(r.spec))}`, { label: 'Baixar', fn: () => download(r) });
    }
    if (state.page === 'relatorios') PAGES_RENDER.relatorios.tick();
  }, 500);

  /* Download: planilha Excel 2003 XML (.xls) com várias abas, montada em js/xls.js. `n` escolhe a versão; sem ele, a atual. */
  function gerarArquivo(r, n) {
    const v = n ? (r.versoes || []).find((x) => x.n === Number(n)) : ultima(r);
    // SIMULAÇÃO DO ERRO (C3): ?falha-download na URL (busca ou hash) faz a geração lançar exceção
    if (/falha-download/.test(location.search + location.hash)) throw new Error('falha simulada');
    const blob = new Blob([XLS.workbookXML(r, v)], { type: 'application/vnd.ms-excel' });
    const nome = XLS.fileName(r, v);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return nome;
  }
  /* Download com retorno (C3): o botão mostra "Preparando..." por cerca de 1 s (simulação), depois baixa e avisa.
     btn é opcional (toast e modal chamam sem botão). Cliques repetidos no mesmo arquivo são ignorados enquanto prepara. */
  const baixando = new Set();
  function download(r, n, btn) {
    const chave = r.id + ':' + (n || 'atual');
    if (baixando.has(chave) || (btn && btn.disabled)) return;
    baixando.add(chave);
    let volta = null;
    if (btn) {
      const orig = { html: btn.innerHTML, title: btn.getAttribute('title'), aria: btn.getAttribute('aria-label') };
      const soIcone = btn.classList.contains('icon-btn');
      btn.disabled = true;
      btn.innerHTML = soIcone ? '<span class="spin"></span>' : '<span class="spin"></span>Preparando...';
      btn.setAttribute('title', 'Preparando...'); btn.setAttribute('aria-label', 'Preparando...');
      volta = () => {
        if (!btn.isConnected) return; // a tela foi redesenhada: o botão novo já nasce normal
        btn.disabled = false; btn.innerHTML = orig.html;
        if (orig.title != null) btn.setAttribute('title', orig.title); else btn.removeAttribute('title');
        if (orig.aria != null) btn.setAttribute('aria-label', orig.aria); else btn.removeAttribute('aria-label');
      };
    }
    setTimeout(() => {
      baixando.delete(chave);
      try {
        const nome = gerarArquivo(r, n);
        UI.toast(`<b>Download iniciado: ${esc(nome)}</b>`);
      } catch (err) {
        UI.toast('<b>Não foi possível baixar.</b>Tente de novo.', { label: 'Tentar de novo', fn: () => download(r, n, btn && btn.isConnected ? btn : null) }, { erro: true });
      }
      if (volta) volta();
    }, 800 + Math.round(Math.random() * 400));
  }

  /* ---------- Moldura ---------- */
  function navHTML() {
    const proc = store.reports.filter((r) => r.status === 'processando').length;
    return `<div class="tabs">${PAGES.map((p) => {
      let badge = '';
      if (p.id === 'relatorios' && proc) badge = `<span class="tab-badge live" title="${proc} em processamento">${proc}</span>`;
      else if (p.id === 'relatorios' && state.unseen) badge = `<span class="tab-badge ok" title="Prontos desde a última visita">${state.unseen}</span>`;
      return `<a class="tab" href="#/${p.id}" ${p.id === state.page ? 'aria-current="page"' : ''}>${icon(p.ic)}<span class="tab-l">${p.nome}</span><span class="tab-s" aria-hidden="true">${p.curto}</span>${badge}</a>`;
    }).join('')}</div>`;
  }
  function updateNav() { const n = document.querySelector('.hdr-nav'); if (n) n.innerHTML = navHTML(); }

  function header() {
    return `<header class="hdr">
      <div class="brand-stripe" aria-hidden="true"><span style="background:var(--brand-magenta)"></span><span style="background:var(--brand-roxo)"></span><span style="background:var(--brand-ciano)"></span><span style="background:var(--brand-amarelo)"></span><span style="background:var(--brand-menta)"></span></div>
      <div class="hdr-main">
        <div class="logo" aria-label="ISG">ISG</div>
        <div class="hdr-titles">
          <div class="hdr-title">Relatórios sob medida</div>
          <div class="hdr-sub">${icon('ai-generate')}<span>Assistente para pedir extrações e cruzamentos dos dados da PADI</span></div>
        </div>
        <div class="user-chip"><span class="av">${icon('user--profile')}</span><span><b>${esc(DATA.usuario.nome)}</b>${esc(DATA.usuario.area)} · ISG</span></div>
      </div>
      <nav class="hdr-nav" aria-label="Seções">${navHTML()}</nav>
    </header>`;
  }

  function modalHTML() {
    const m = state.modal;
    if (!m) return '';
    setTimeout(() => { m.shown = true; }, 0);
    if (m.kind === 'proc') {
      const r = find(m.id);
      const steps = ['Conferindo o pedido', 'Checando o acesso às bases', 'Registrando na fila de processamento'];
      if (m.step < 3) {
        return `<div class="overlay ${m.shown ? '' : 'enter'}"><div class="modal ${m.kind === 'proc' && m.step >= 3 ? 'swap' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="modal-bd">
          <h3 id="mt">Enviando o pedido</h3><p>${esc(E.title(r.spec))}</p>
          <ul class="steps">${steps.map((t, i) => `<li class="${i < m.step ? 'done' : i === m.step ? 'doing' : 'todo'}">${i < m.step ? `<span class="${i === m.step - 1 ? 'popping' : ''}" style="display:inline-flex">${icon('checkmark--filled', 'icon-20')}</span>` : i === m.step ? '<span class="spin"></span>' : '<span class="dot"></span>'}${t}</li>`).join('')}</ul>
        </div><div class="modal-ft"></div></div></div>`;
      }
      return `<div class="overlay ${m.shown ? '' : 'enter'}"><div class="modal ${m.kind === 'proc' && m.step >= 3 ? 'swap' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="modal-bd">
        <div class="big-ok">${icon('checkmark--filled')}</div>
        <h3 id="mt">Pedido registrado</h3>
        <p>Ele já está em <b>Meus relatórios</b>, com o status de processamento. A planilha fica pronta em cerca de 1 minuto e avisamos aqui quando terminar.</p>
      </div><div class="modal-ft"><button class="btn btn-secondary" data-modal="novo">Fazer outro pedido</button><button class="btn btn-primary" data-modal="fila">Acompanhar em Meus relatórios${icon('arrow--right')}</button></div></div></div>`;
    }
    if (m.kind === 'draft') {
      const r = find(m.id);
      return `<div class="overlay ${m.shown ? '' : 'enter'}"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt" aria-busy="true"><div class="modal-bd">
        <h3 id="mt">Salvando rascunho</h3><p>${esc(titleOf(r))}</p>
        <ul class="steps"><li class="doing"><span class="spin"></span>Guardando a conversa e os blocos montados até aqui</li></ul>
        <p class="muted" style="margin-top:8px">Em seguida você vai para <b>Meus relatórios</b>, onde pode retomar o pedido quando quiser.</p>
      </div><div class="modal-ft"></div></div></div>`;
    }
    if (m.kind === 'reproc') {
      const r = find(m.id);
      return `<div class="overlay ${m.shown ? '' : 'enter'}"><div class="modal ${m.kind === 'proc' && m.step >= 3 ? 'swap' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="modal-bd">
        <h3 id="mt">Reprocessar este relatório?</h3>
        <p><b>${esc(E.title(r.spec))}</b></p>
        <p style="margin-top:8px">Vou gerar uma <b>nova versão</b> com os dados de hoje. A versão atual continua guardada e o pedido não muda.</p>
        <p style="margin-top:8px">Para mudar o pedido, use “Criar um novo a partir deste”.</p>
      </div><div class="modal-ft"><button class="btn btn-secondary" data-modal="cancel">Cancelar</button><button class="btn btn-primary" data-modal="reproc">Reprocessar${icon('renew')}</button></div></div></div>`;
    }
    if (m.kind === 'del') {
      const r = find(m.id);
      const draft = r.status === 'rascunho';
      const txt = draft ? 'A conversa e os blocos montados até aqui somem. Não dá para desfazer.'
        : 'O relatório sai de Meus relatórios, com a planilha e a avaliação de qualidade. Não dá para desfazer. Se quiser guardar a planilha, baixe antes.';
      return `<div class="overlay ${m.shown ? '' : 'enter'}"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="modal-bd">
        <h3 id="mt">Excluir este ${draft ? 'rascunho' : 'relatório'}?</h3>
        <p><b>${esc(titleOf(r))}</b></p>
        <p style="margin-top:8px">${txt}</p>
      </div><div class="modal-ft"><button class="btn btn-secondary" data-modal="cancel">Cancelar</button>${draft ? '' : `<button class="btn btn-secondary" data-modal="del-dl">Baixar antes${icon('download')}</button>`}<button class="btn btn-danger" data-modal="del">Excluir ${draft ? 'rascunho' : 'relatório'}${icon('trash-can')}</button></div></div></div>`;
    }
    if (m.kind === 'qual') return PAGES_RENDER.relatorios.qualModal(m);
    return '';
  }

  function render() {
    const page = PAGES.find((p) => p.id === state.page) || PAGES[0];
    const mod = PAGES_RENDER[page.id];
    if (mod.before) mod.before(state);
    const app = document.getElementById('app');
    app.className = `app page-${page.id}`;
    app.innerHTML = header() + `<main class="page ${state.routeAnim ? 'page-enter' : ''}">${mod.render(state)}</main>` + modalHTML();
    document.title = `${page.nome} · Relatórios sob medida · protótipo`;
    if (mod.after) mod.after(state);
  }

  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    state.page = PAGES.some((p) => p.id === path) ? path : 'novo';
    state.params = Object.fromEntries(new URLSearchParams(qs || ''));
    if (state.page === 'relatorios') state.unseen = 0;
    if (state.chat) state.chat.pop = null;
    state.routeAnim = true;
    render();
    state.routeAnim = false;
    if (!state.params.id) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-modal]');
    if (!b) return;
    const k = b.dataset.modal, m = state.modal;
    if (k === 'cancel') { state.modal = null; render(); }
    if (k === 'reproc') reprocess(m.id);
    if (k === 'del') removeReport(m.id);
    if (k === 'del-dl') download(find(m.id));
    if (k === 'fila') { state.reps.newId = m.id; state.reps.filtro = 'todos'; state.reps.q = ''; state.modal = null; state.chat = NOVO.fresh(); if (location.hash === '#/relatorios') render(); else location.hash = '#/relatorios'; }
    if (k === 'novo') { state.modal = null; state.chat = NOVO.fresh(); render(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.modal && ['reproc', 'del'].includes(state.modal.kind)) { state.modal = null; render(); } });
  // Esc na avaliação de qualidade fica a cargo da página Meus relatórios (guarda o voto já dado)

  window.APP = { state, store, render, submit, save, find, download, titleOf, openInNovo, ultima, basesNovas, draftCreated, verRascunho };
  route();
})();
