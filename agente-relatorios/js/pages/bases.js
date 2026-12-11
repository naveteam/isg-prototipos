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
      <div class="base-grid ${APP.state.routeAnim ? 'stagger' : ''}" id="base-grid">${DATA.BASES.map((b, i) => cardHTML(b, i)).join('')}
        <button class="card base-card base-suggest" data-sugerir style="--i:${DATA.BASES.length}">${icon('add')}<b>Falta uma base? Sugira</b><span>Conte qual dado você precisa e o time de dados avalia.</span></button></div>`;
  }
  /* Sugestão de nova base (C6). SIMULAÇÃO: nada é enviado a lugar nenhum; só fecha e mostra o aviso. */
  const novaSugestao = () => ({ kind: 'base', nome: '', uf: '', texto: '', erros: {}, focus: 'nome' });
  function sugestaoModal(m) {
    const ufs = Object.keys(DATA.UFS).map((u) => `<option value="${u}" ${m.uf === u ? 'selected' : ''}>${esc(DATA.UFS[u].nome)} (${u})</option>`).join('');
    const err = (k, msg) => (m.erros[k] ? `<p class="fld-err" id="err-${k}" role="alert">${msg}</p>` : '');
    const inv = (k) => (m.erros[k] ? `aria-invalid="true" aria-describedby="err-${k}"` : '');
    return `<div class="overlay ${m.shown ? '' : 'enter'}"><div class="modal modal-base" role="dialog" aria-modal="true" aria-labelledby="mt-base"><form data-bform novalidate><div class="modal-bd">
      <h3 id="mt-base">Sugerir uma base</h3>
      <p>Conte qual dado falta. O time de dados avalia a sugestão.</p>
      <div class="fld"><label for="bf-nome">Nome da base</label><input id="bf-nome" data-bf="nome" type="text" value="${esc(m.nome)}" autocomplete="off" ${inv('nome')}>${err('nome', 'Escreva o nome da base.')}</div>
      <div class="fld"><label for="bf-uf">Estado</label><select id="bf-uf" data-bf="uf"><option value="" ${m.uf ? '' : 'selected'}>Selecione</option>${ufs}<option value="outra" ${m.uf === 'outra' ? 'selected' : ''}>Outra</option></select></div>
      <div class="fld"><label for="bf-texto">Para que serve</label><textarea id="bf-texto" data-bf="texto" rows="3" ${inv('texto')}>${esc(m.texto)}</textarea>${err('texto', 'Conte para que você usaria esta base.')}</div>
    </div><div class="modal-ft"><button type="button" class="btn btn-secondary" data-bcancel>Cancelar</button><button type="submit" class="btn btn-primary">Enviar sugestão${icon('send--alt')}</button></div></form></div></div>`;
  }
  function fechaSugestao() { APP.state.modal = null; APP.render(); }
  function enviaSugestao() {
    const m = APP.state.modal;
    m.erros = {};
    if (!m.nome.trim()) m.erros.nome = 1;
    if (!m.texto.trim()) m.erros.texto = 1;
    if (m.erros.nome || m.erros.texto) { m.focus = m.erros.nome ? 'nome' : 'texto'; APP.render(); return; }
    fechaSugestao();
    UI.toast('<b>Sugestão enviada ao time de dados.</b>');
  }

  function after(state) {
    const m = state.modal;
    if (m && m.kind === 'base' && m.focus) { const el = document.querySelector(`[data-bf="${m.focus}"]`); m.focus = null; if (el) el.focus(); }
    const id = state.params.id;
    if (id) { const el = document.getElementById('base-' + id); if (el) el.scrollIntoView({ block: 'center' }); }
  }

  const onPage = () => APP.state.page === 'bases';
  const inBase = () => APP.state.modal && APP.state.modal.kind === 'base';
  document.addEventListener('input', (e) => { const f = onPage() && inBase() && e.target.closest('[data-bf]'); if (f) APP.state.modal[f.dataset.bf] = f.value; });
  document.addEventListener('submit', (e) => { if (onPage() && inBase() && e.target.closest('[data-bform]')) { e.preventDefault(); enviaSugestao(); } });
  document.addEventListener('keydown', (e) => { if (onPage() && inBase() && e.key === 'Escape') fechaSugestao(); });
  document.addEventListener('click', (e) => {
    if (!onPage()) return;
    if (inBase()) { if (e.target.closest('[data-bcancel]')) fechaSugestao(); return; }
    if (e.target.closest('[data-sugerir]')) { APP.state.modal = novaSugestao(); APP.render(); return; }
    const a = e.target.closest('[data-ask]');
    if (a) { APP.state.chat = NOVO.fresh(); location.hash = '#/novo'; setTimeout(() => NOVO.userSend(a.dataset.ask), 60); }
  });

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.bases = { render, after, sugestaoModal };
})();
