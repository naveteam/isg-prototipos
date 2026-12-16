/* Página "Bases disponíveis": catálogo informativo do que o agente consegue consultar. */
(function () {
  const { icon, esc } = UI;
  const ICON_CAT = { padi: 'chart--line', coleta: 'user--multiple', contexto: 'building', externa: 'catalog' };

  function cardHTML(b, i) {
    const soon = b.status === 'em-breve';
    const fact = (lbl, arr, cls) => (arr && arr.length ? `<dt>${lbl}</dt><dd>${arr.map((x) => `<span class="chip ${cls || ''}">${esc(x)}</span>`).join('')}</dd>` : '');
    const cob = b.cobertura || { ufs: [], anos: [] };
    const cobFact = (lbl, arr, cls) => (arr.length ? fact(lbl, arr, cls) : `<dt>${lbl}</dt><dd><span class="muted">A definir</span></dd>`);
    return `<article class="card base-card ${soon ? 'soon' : ''}" id="base-${b.id}" style="--i:${i || 0}">
      <div class="base-top"><span class="base-ic">${icon(ICON_CAT[b.cat] || 'data--base')}</span>
        <div><div class="base-name">${esc(b.nome)}</div><div class="base-cat">${esc(DATA.CATEGORIAS[b.cat])}${b.novidade ? ' · ' + esc(b.novidade) : ''}</div></div>
        <span class="spacer"></span>${b.atualizada ? `<span class="stag">Atualizada em ${b.atualizada}</span>` : ''}</div>
      <p class="base-desc">${esc(b.descricao)}</p>
      <dl class="facts">${fact('Nível', b.nivel)}${cobFact('Redes', cob.ufs)}${cobFact('Anos', cob.anos, 'year')}<dt>Atualizada em</dt><dd>${b.atualizada ? esc(b.atualizada) : '<span class="muted">Ainda não disponível</span>'}</dd>${fact('Públicos', b.publicos)}${fact('Campos', b.campos)}${fact('Cruza com', b.cruza)}</dl>
      ${b.exemplos.length ? `<div class="base-ex"><span class="lbl">Dá para pedir, por exemplo:</span>${b.exemplos.map((x) => `<button class="btn btn-ghost" data-ask="${esc(x)}">${icon('chat')}<span>${esc(x)}</span></button>`).join('')}</div>`
        : soon ? '<div class="base-ex"><span class="lbl">Ainda não entra nos pedidos.</span></div>' : ''}
    </article>`;
  }

  function render() {
    return `<div class="page-q"><h1>Bases disponíveis</h1><p>Bases que o assistente pode usar nos seus relatórios. Abra uma base para ver o que tem nela.</p></div>
      <div class="base-grid ${APP.state.routeAnim ? 'stagger' : ''}" id="base-grid">${DATA.BASES.map((b, i) => cardHTML(b, i)).join('')}</div>`;
  }
  function after(state) {
    const id = state.params.id;
    if (id) { const el = document.getElementById('base-' + id); if (el) el.scrollIntoView({ block: 'center' }); }
  }

  const onPage = () => APP.state.page === 'bases';
  document.addEventListener('click', (e) => {
    if (!onPage()) return;
    const a = e.target.closest('[data-ask]');
    if (a) { APP.state.chat = NOVO.fresh(); location.hash = '#/novo'; setTimeout(() => NOVO.userSend(a.dataset.ask), 60); }
  });

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.bases = { render, after };
})();
