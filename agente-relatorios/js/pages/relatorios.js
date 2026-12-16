/* Página "Meus relatórios": a fila de processamento e o histórico de pedidos. */
(function () {
  const E = window.ENGINE;
  const { icon, esc } = UI;
  const R = () => APP.state.reps;

  const BASES_LBL = 'Bases usadas neste relatório';
  const STAGES = ['Na fila', 'Consultando as bases', 'Montando a planilha'];
  function progress(r) {
    const now = Date.now();
    if (now < r.inicio) return { p: 0, stage: STAGES[0] };
    const p = Math.min(0.99, (now - r.inicio) / r.duracao);
    return { p, stage: p < 0.15 ? STAGES[0] : p < 0.6 ? STAGES[1] : STAGES[2] };
  }

  function matches(r, q) {
    if (!q) return true;
    const hay = E.norm([APP.titleOf(r), E.sentenceText(r.spec), E.bases(r.spec).map((b) => b.label).join(' ')].join(' '));
    return E.norm(q).trim().split(' ').every((w) => hay.includes(w));
  }
  function filtered() {
    const st = R();
    return APP.store.reports.filter((r) => matches(r, st.q) && (
      st.filtro === 'todos' || (st.filtro === 'fav' && r.fav) || (st.filtro === 'rasc' && r.status === 'rascunho')));
  }

  /* Dica do botão de reprocessar (C5): atualizar dados é um caminho, mudar o pedido é outro */
  const REPROC_TIP = 'Gera uma nova versão com os dados de hoje. A versão atual continua guardada e o pedido não muda. Para mudar o pedido, use “Criar um novo a partir deste”.';
  /* Data curta com rótulo (C2): dd/mm hh:mm, com o ano só quando não é o corrente */
  function dm(iso) {
    const d = UI.fmtDate(iso), ano = new Date(iso).getFullYear() === new Date().getFullYear();
    return `${ano ? d.slice(0, 5) : d} ${UI.fmtTime(iso)}`;
  }
  /* Versão e data de geração no lugar das bases e do "Pedido em": a V1 já marca quando o pedido foi feito */
  function datasHTML(r) {
    if (r.status === 'rascunho') return `<div class="rep-dates">${esc(`Rascunho salvo em ${dm(r.editadoEm)}`)}</div>`;
    const v = APP.ultima(r), n = (r.versoes || []).length;
    if (r.status === 'processando') return `<div class="rep-dates"><span class="ver-chip">V${n + 1}</span>Gerando...${v ? `<span class="muted"> · V${v.n} gerada em ${dm(v.geradoEm)}</span>` : ''}</div>`;
    const gen = v ? v.geradoEm : r.geradoEm;
    return `<div class="rep-dates"><span class="ver-chip" ${v && v.n > 1 ? `title="Há ${v.n} versões. Veja nos detalhes, aba Versões."` : ''}>V${v ? v.n : 1}</span>Gerado em ${esc(dm(gen))}</div>`;
  }

  function statusHTML(r) {
    if (r.status === 'processando') {
      const pr = progress(r);
      return `<div class="st"><span class="st-l"><span class="spin"></span><span data-stage="${r.id}">${pr.stage}</span></span>
        <div class="bar" role="progressbar" aria-label="Andamento"><i data-prog="${r.id}" style="width:${Math.round(pr.p * 100)}%"></i></div>
        <span class="st-sub">${(r.versoes || []).length ? 'Gerando a V' + (r.versoes.length + 1) + ' com os dados de hoje' : 'Leva cerca de 1 minuto'}</span></div>`;
    }
    const novas = APP.basesNovas(r);
    if (novas.length) {
      const n = novas[0], mais = novas.length > 1 ? ` e mais ${novas.length - 1}` : '';
      return `<div class="st"><span class="st-l stale">${icon('warning--alt')}Há dados mais novos</span><span class="st-sub">A base ${esc(n.nome)}${mais} foi atualizada em ${esc(n.em.slice(0, 5))}, depois deste relatório.</span>
        <button class="link-btn" data-reproc="${r.id}" title="${esc(REPROC_TIP)}">Reprocessar com a base atual</button></div>`;
    }
    return `<div class="st"><span class="st-l ok">${icon('checkmark--filled')}Concluído</span></div>`;
  }

  /* ---------- Qualidade do relatório: voto rápido no card e detalhes na modal ---------- */
  const QUAL = {
    up: { titulo: 'O que ficou bom?', itens: [
      ['certo', 'Os números batem com o que eu esperava'],
      ['completo', 'Veio tudo o que eu pedi'],
      ['formato', 'A planilha está fácil de usar'],
      ['rapido', 'Ficou pronto no tempo que eu precisava'],
    ] },
    down: { titulo: 'O que deu errado?', itens: [
      ['dados', 'Números errados ou que não batem com outra fonte'],
      ['entendeu', 'O agente entendeu o pedido de outro jeito'],
      ['faltou', 'Faltou informação que eu pedi'],
      ['sobrou', 'Veio coisa que eu não pedi'],
      ['formato', 'A planilha é difícil de usar'],
      ['demora', 'Demorou demais'],
    ] },
  };
  function qualHTML(r) {
    if (!r.geradoEm || r.status === 'processando') return '';
    const q = r.qualidade || {};
    const b = (v, nome) => {
      const on = q.voto === v;
      const ic = (v === 'up' ? 'thumbs-up' : 'thumbs-down') + (on ? '--filled' : '');
      return `<button class="qual-btn ${v}" data-qual="${r.id}" data-voto="${v}" aria-pressed="${on}" title="${nome}" aria-label="${nome}">${icon(ic)}</button>`;
    };
    const extra = !q.voto ? '' : q.enviado
      ? `<span class="qual-st">${icon('checkmark')}Enviada ao time de dados</span><button class="link" data-qual="${r.id}" data-voto="${q.voto}">Editar</button>`
      : `<button class="link" data-qual="${r.id}" data-voto="${q.voto}">Contar mais ao time</button>`;
    return `<div class="qual" role="group" aria-label="Qualidade do relatório"><span class="qual-l">Qualidade do relatório:</span>${b('up', 'Ficou bom')}${b('down', 'Tem problema')}${extra}</div>`;
  }

  function qualModal(m) {
    const r = APP.find(m.id);
    const cfg = QUAL[m.voto];
    const opts = cfg.itens.map(([v, label]) => ({ v, label }));
    return `<div class="overlay ${m.shown ? '' : 'enter'}"><div class="modal modal-qual" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="modal-bd">
      <h3 id="mt">Avaliar o relatório</h3>
      <p><b>${esc(E.title(r.spec))}</b></p>
      <div class="switch qual-switch" role="radiogroup" aria-label="Avaliação">
        <button role="radio" data-qvoto="up" aria-pressed="${m.voto === 'up'}" aria-checked="${m.voto === 'up'}">${icon(m.voto === 'up' ? 'thumbs-up--filled' : 'thumbs-up')}Ficou bom</button>
        <button role="radio" data-qvoto="down" aria-pressed="${m.voto === 'down'}" aria-checked="${m.voto === 'down'}">${icon(m.voto === 'down' ? 'thumbs-down--filled' : 'thumbs-down')}Tem problema</button>
      </div>
      <div class="qual-sec"><div class="qual-h">${cfg.titulo} <span>Marque quantos quiser</span></div>${UI.optionsHTML(opts, m.itens, true, 'data-qopt')}</div>
      <label class="qual-sec qual-txt"><span class="qual-h">${m.voto === 'down' ? 'Conte o que esperava ver' : 'Quer comentar algo?'} <span>Opcional</span></span>
        <textarea data-qtext rows="3" placeholder="${m.voto === 'down' ? 'Ex.: a escola X aparece com NPS 80, mas no painel está 62' : 'Ex.: usei na reunião com a regional de Cuiabá'}">${esc(m.texto)}</textarea></label>
      ${UI.optionsHTML([{ v: 'sim', label: 'Pode me chamar para conversar sobre este relatório' }], m.contato ? ['sim'] : [], true, 'data-qcontato')}
      <p class="qual-note">${icon('information')}Vai para o time de dados junto com o pedido, os blocos e o SQL gerado.</p>
    </div><div class="modal-ft"><button class="btn btn-secondary" data-qclose>Agora não</button><button class="btn btn-primary" data-qsend>Enviar ao time${icon('send--alt')}</button></div></div></div>`;
  }
  function openQual(r, voto) {
    const prev = r.qualidade || {};
    const same = prev.voto === voto;
    r.qualidade = Object.assign({}, same ? prev : { itens: [], texto: '', contato: false, enviado: false }, { voto });
    APP.save();
    APP.state.modal = { kind: 'qual', id: r.id, voto, itens: (r.qualidade.itens || []).slice(), texto: r.qualidade.texto || '', contato: !!r.qualidade.contato };
    APP.render();
  }
  function closeQual(send) {
    const m = APP.state.modal, r = APP.find(m.id);
    if (send) {
      r.qualidade = { voto: m.voto, itens: m.itens, texto: m.texto.trim(), contato: m.contato, enviado: true, em: new Date().toISOString() };
      UI.toast(`<b>Avaliação enviada ao time de dados</b>${esc(E.title(r.spec))}`);
    } else {
      r.qualidade.voto = m.voto;
      UI.toast(`<b>Obrigado pela avaliação</b>Dá para contar mais depois, no card do relatório.`);
    }
    APP.save(); APP.state.modal = null; APP.render();
  }

  /* ---------- Detalhes: "Como este relatório foi gerado" (abas Sobre o relatório, Blocos, Versões e SQL gerado) ---------- */
  const DTABS = [['sobre', 'Sobre o relatório', 'document'], ['blocos', 'Blocos', 'flow'], ['versoes', 'Versões', 'renew'], ['sql', 'SQL gerado', 'sql']];
  function versoesHTML(r) {
    const vs = (r.versoes || []).slice().reverse();
    if (!vs.length) return '<p class="ver-note">A primeira versão aparece quando o relatório ficar pronto.</p>';
    const cur = vs[0].n;
    return `${vs.length === 1 ? '<p class="ver-note">Este relatório ainda não foi reprocessado.</p>' : ''}
      <div class="ver-wrap"><table class="ver-table"><thead><tr><th>Versão</th><th>Gerado em</th><th>Quem pediu</th><th>Bases usadas, com a data de cada</th><th></th></tr></thead><tbody>${vs.map((v) => `<tr>
        <td><b>V${v.n}</b>${v.n === cur ? '<span class="ver-cur">Atual</span>' : ''}</td>
        <td>${UI.fmtDate(v.geradoEm)} ${UI.fmtTime(v.geradoEm)}</td><td>${esc(v.pedidoPor)}</td>
        <td><ul>${v.bases.map((b) => `<li>${esc(b.nome)} <span class="muted">· atualizada em ${esc(b.atualizada.slice(0, 5))}</span></li>`).join('')}</ul></td>
        <td><button class="btn btn-secondary btn-sm" data-dlv="${r.id}" data-n="${v.n}" title="Baixar a V${v.n}">Baixar${icon('download')}</button></td></tr>`).join('')}</tbody></table></div>`;
  }
  function detailHTML(r) {
    const st = R();
    const tab = DTABS.some((x) => x[0] === st.tabs[r.id]) ? st.tabs[r.id] : 'sobre';
    const v = APP.ultima(r);
    let body = '';
    if (tab === 'sobre') {
      const meta = v ? { geradoEm: v.geradoEm, versao: v.n, bases: v.bases, linhas: v.linhas } : { versao: 1 };
      // Sem a frase do pedido e sem a lista de filtros: os dois repetem os blocos. As bases, que saíram do cartão, entram aqui.
      const secs = E.about(r.spec, meta).filter((x) => !['O pedido', 'Filtros', 'Bases usadas neste relatório'].includes(x.t));
      body = `<dl class="rep-facts"><dt>Relatório</dt><dd>${esc(E.title(r.spec))}</dd><dt>Pedido em</dt><dd>${UI.fmtDate(r.criadoEm)} às ${UI.fmtTime(r.criadoEm)}</dd></dl>
        ${UI.badgesHTML(r.spec, { labelText: BASES_LBL, snap: v && v.bases })}
        ${UI.aboutHTML(secs)}`;
    } else if (tab === 'blocos') {
      body = UI.blocksHTML(r.spec, { readonly: true, mini: true });
    } else if (tab === 'sql') {
      body = UI.sqlHTML(r.spec, 'Consulta que o agente montou a partir dos blocos e rodou nas bases. Serve para o time de dados auditar o resultado.');
    } else body = versoesHTML(r);
    return `<div class="rep-more ${st.justOpened === r.id ? 'opening' : ''}">
      <h3 class="rep-more-ttl">Como este relatório foi gerado</h3>
      <div class="line-tabs rep-tabs" role="tablist" aria-label="Como este relatório foi gerado">${DTABS.map(([id, nome, ic]) =>
        `<button role="tab" data-dtab="${id}" data-rid="${r.id}" aria-pressed="${tab === id}" aria-selected="${tab === id}">${icon(ic)}${nome}</button>`).join('')}</div>
      <div class="rep-tab-body ${st.tabAnim === r.id ? 'swap' : ''}" role="tabpanel">${body}</div></div>`;
  }

  /* Card de rascunho: borda tracejada, sem estrela, sem download nem avaliação. Clicar continua a edição. */
  function draftRowHTML(r, idx) {
    const st = R();
    const p = NOVO.progressOf(r.spec);
    const sub = p.faltam ? `${p.filled} de ${p.req} blocos · falta${p.faltam > 1 ? 'm' : ''} ${p.faltam}` : 'Pronto para gerar';
    return `<article class="rep draft ${st.newId === r.id ? 'new' : ''}" data-rep="${r.id}" data-resume="${r.id}" style="--i:${idx || 0}">
      <div class="rep-row">
        <span class="draft-ic" aria-hidden="true">${icon('edit')}</span>
        <div class="rep-main"><div class="rep-ttl">${esc(APP.titleOf(r))}</div>${datasHTML(r)}
          ${r.spec.medida ? '' : '<p class="draft-empty">O agente ainda não sabe o que medir. Continue a conversa para montar os blocos.</p>'}</div>
        <div class="st"><span class="st-l draft">${icon('edit')}Rascunho</span>
          <span class="progress-seg" aria-hidden="true">${Array.from({ length: p.req }, (_, i) => `<i class="${i < p.filled ? 'on' : ''}"></i>`).join('')}</span>
          <span class="st-sub">${sub}</span></div>
        <div class="rep-act">
          <button class="btn btn-secondary btn-sm" data-resume="${r.id}">Continuar${icon('arrow--right')}</button>
          <button class="icon-btn" data-del="${r.id}" title="Excluir rascunho" aria-label="Excluir rascunho">${icon('trash-can')}</button>
        </div>
      </div>
    </article>`;
  }

  function rowHTML(r, idx) {
    if (r.status === 'rascunho') return draftRowHTML(r, idx);
    const st = R();
    const open = st.open.includes(r.id);
    const proc = r.status === 'processando';
    return `<article class="rep ${open ? 'open' : ''} ${r.fav ? 'fav' : ''} ${st.newId === r.id ? 'new' : ''} ${r._just ? 'just-done' : ''}" data-rep="${r.id}" style="--i:${idx || 0}">
      <div class="rep-row">
        <button class="star ${st.popStar === r.id ? 'popping' : ''}" data-star="${r.id}" aria-pressed="${!!r.fav}" aria-label="${r.fav ? 'Tirar dos favoritos' : 'Marcar como favorito'}" title="${r.fav ? 'Tirar dos favoritos' : 'Favoritar'}">${icon(r.fav ? 'star--filled' : 'star')}</button>
        <div class="rep-main"><div class="rep-ttl">${esc(E.title(r.spec))}</div>${datasHTML(r)}${qualHTML(r)}</div>
        ${statusHTML(r)}
        <div class="rep-act">
          ${proc ? `<button class="icon-btn" disabled title="Gerando a planilha" aria-label="Gerando a planilha"><span class="spin"></span></button>`
            : `<button class="icon-btn primary" data-dl="${r.id}" title="Baixar a planilha" aria-label="Baixar a planilha">${icon('download')}</button>`}
          <button class="icon-btn" data-reproc="${r.id}" ${proc ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''} title="${esc(REPROC_TIP)}" aria-label="Reprocessar: gerar nova versão">${icon('renew')}</button>
          <button class="icon-btn" data-from="${r.id}" title="Criar um novo a partir deste" aria-label="Criar um novo a partir deste">${icon('copy')}</button>
          <button class="icon-btn" data-open="${r.id}" aria-expanded="${open}" title="${open ? 'Fechar detalhes' : 'Ver como foi gerado: pedido, blocos e SQL'}" aria-label="${open ? 'Fechar detalhes' : 'Ver como foi gerado: pedido, blocos e SQL'}">${icon(open ? 'view--off' : 'view')}</button>
          <button class="icon-btn" data-del="${r.id}" ${proc ? 'disabled style="opacity:.4;cursor:not-allowed" title="Espere terminar de gerar para excluir"' : 'title="Excluir relatório"'} aria-label="Excluir relatório">${icon('trash-can')}</button>
        </div>
      </div>
      ${open ? detailHTML(r) : ''}
    </article>`;
  }

  /* Dica da primeira vez que favorita (C1): diz onde achar os favoritos. A marca fica no navegador. */
  const FAV_KEY = 'agente-relatorios-fav-dica';
  function favDica(r) {
    if (!r.fav) return;
    let visto = false;
    try { visto = !!localStorage.getItem(FAV_KEY); localStorage.setItem(FAV_KEY, '1'); } catch (e) { /* sem storage */ }
    if (visto) return;
    UI.toast('<b>Adicionado aos favoritos.</b>Filtre por Favoritos no topo da lista.', { label: 'Ver favoritos', fn: () => { R().filtro = 'fav'; R().q = ''; APP.render(); } });
  }

  function listHTML() {
    const list = filtered();
    if (!list.length) {
      const st = R();
      if (st.filtro === 'rasc' && !st.q) return `<div class="empty-state">${icon('edit', 'icon-24')}<h3>Nenhum rascunho</h3><p>Para guardar um pedido inacabado e continuar depois, use “Salvar como rascunho” em Novo relatório.</p></div>`;
      return `<div class="empty-state">${icon('search', 'icon-24')}<h3>Nenhum relatório encontrado</h3><p>${st.q ? `Nada com “${esc(st.q)}”. ` : ''}Tente outro termo ou limpe os filtros.</p></div>`;
    }
    return list.map((r, i) => rowHTML(r, i)).join('');
  }

  /* Linha acima da lista quando há filtro ligado: deixa claro o que está escondido e dá a saída */
  function scopeHTML(st) {
    if (st.filtro === 'todos') return '';
    const so = `Mostrando só ${{ fav: 'favoritos', rasc: 'rascunhos' }[st.filtro]}`;
    return `<div class="scope-line" role="status">${icon('filter')}<span>${so}${st.q ? ` com “${esc(st.q)}”` : ''}</span><span class="dot-sep" aria-hidden="true">·</span><button class="link-btn" data-rfilter="todos">Ver todos</button></div>`;
  }

  function render() {
    const st = R(), all = APP.store.reports;
    const n = { todos: all.length, fav: all.filter((r) => r.fav).length, rasc: all.filter((r) => r.status === 'rascunho').length };
    const f = [['todos', 'Todos'], ['fav', 'Favoritos'], ['rasc', 'Rascunhos']];
    const ic = { fav: 'star--filled', rasc: 'edit' };
    return `<div class="page-q"><h1>Meus relatórios</h1><p>Só você vê estes relatórios. Para enviar a alguém, baixe a planilha e compartilhe o arquivo.</p></div>
      <div class="rep-bar">
        <div class="line-tabs rep-filters" role="tablist" aria-label="Filtrar relatórios">${f.map(([k, l]) => `<button role="tab" data-rfilter="${k}" aria-selected="${st.filtro === k}">${ic[k] ? icon(ic[k]) : ''}${l}<span class="cnt">${n[k]}</span></button>`).join('')}</div>
        <label class="search">${icon('search')}<input id="rep-q" type="search" value="${esc(st.q)}" placeholder="Buscar por tema, rede, ano ou base. Ex.: NPS SP" aria-label="Buscar relatórios"></label>
      </div>
      <div id="rep-scope-box">${scopeHTML(st)}</div>
      <div class="rep-list ${APP.state.routeAnim ? 'stagger' : ''}" id="rep-list">${listHTML()}</div>`;
  }
  function renderList() {
    const el = document.getElementById('rep-list');
    if (el) el.innerHTML = listHTML();
    const sc = document.getElementById('rep-scope-box');
    if (sc) sc.innerHTML = scopeHTML(R());
  }

  /* Atualiza só as barras de andamento, sem redesenhar a página */
  function tick() {
    APP.store.reports.forEach((r) => {
      if (r.status !== 'processando') return;
      const pr = progress(r);
      const b = document.querySelector(`[data-prog="${r.id}"]`); if (b) b.style.width = Math.round(pr.p * 100) + '%';
      const s = document.querySelector(`[data-stage="${r.id}"]`); if (s) s.textContent = pr.stage;
    });
  }

  const onPage = () => APP.state.page === 'relatorios';
  const inQual = () => APP.state.modal && APP.state.modal.kind === 'qual';
  document.addEventListener('input', (e) => {
    if (!onPage()) return;
    if (inQual() && e.target.matches('[data-qtext]')) { APP.state.modal.texto = e.target.value; return; }
    if (e.target.id !== 'rep-q') return;
    R().q = e.target.value; renderList();
  });
  /* Cliques dentro da modal de qualidade */
  document.addEventListener('click', (e) => {
    if (!onPage() || !inQual()) return;
    const m = APP.state.modal, t = e.target;
    if (t.classList.contains('overlay') || t.closest('[data-qclose]')) { closeQual(false); return; }
    if (t.closest('[data-qsend]')) { closeQual(true); return; }
    const vt = t.closest('[data-qvoto]');
    if (vt && vt.dataset.qvoto !== m.voto) { m.voto = vt.dataset.qvoto; m.itens = []; APP.render(); return; }
    const o = t.closest('[data-qopt]');
    if (o) { const v = o.dataset.qopt; m.itens = m.itens.includes(v) ? m.itens.filter((x) => x !== v) : m.itens.concat(v); APP.render(); return; }
    if (t.closest('[data-qcontato]')) { m.contato = !m.contato; APP.render(); }
  });
  document.addEventListener('keydown', (e) => { if (onPage() && inQual() && e.key === 'Escape') closeQual(false); });
  document.addEventListener('click', (e) => {
    if (!onPage() || APP.state.modal) return;
    const t = e.target, st = R();
    const fl = t.closest('[data-rfilter]'); if (fl) { st.filtro = fl.dataset.rfilter; APP.render(); return; }
    const star = t.closest('[data-star]');
    if (star) {
      const r = APP.find(star.dataset.star); r.fav = !r.fav; APP.save(); st.newId = null; st.popStar = r.fav ? r.id : null; APP.render(); st.popStar = null;
      favDica(r);
      return;
    }
    const op = t.closest('[data-open]');
    if (op) { const id = op.dataset.open; const opening = !st.open.includes(id); st.open = opening ? st.open.concat(id) : st.open.filter((x) => x !== id); st.newId = null; st.justOpened = opening ? id : null; APP.render(); st.justOpened = null; return; }
    const dv = t.closest('[data-dlv]');
    if (dv) { APP.download(APP.find(dv.dataset.dlv), dv.dataset.n, dv); return; }
    const dl = t.closest('[data-dl]');
    if (dl) { APP.download(APP.find(dl.dataset.dl), null, dl); return; }
    const dt = t.closest('[data-dtab]');
    if (dt) { const id = dt.dataset.rid; if (st.tabs[id] !== dt.dataset.dtab) st.tabAnim = id; st.tabs[id] = dt.dataset.dtab; APP.render(); st.tabAnim = null; return; }
    const qb = t.closest('[data-qual]');
    if (qb) { openQual(APP.find(qb.dataset.qual), qb.dataset.voto); return; }
    const rp = t.closest('[data-reproc]');
    if (rp && !rp.disabled) { APP.state.modal = { kind: 'reproc', id: rp.dataset.reproc }; APP.render(); return; }
    const fr = t.closest('[data-from]');
    if (fr) { APP.openInNovo('from', fr.dataset.from); return; }
    const del = t.closest('[data-del]');
    if (del && !del.disabled) { APP.state.modal = { kind: 'del', id: del.dataset.del }; APP.render(); return; }
    const rs = t.closest('[data-resume]');
    if (rs) APP.openInNovo('draft', rs.dataset.resume);
  });

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.relatorios = { render, after: () => {
    const st = R();
    if (st.scrollTo) {
      const id = st.scrollTo; st.scrollTo = null;
      requestAnimationFrame(() => { const el = document.querySelector(`[data-rep="${id}"]`); if (el) el.scrollIntoView({ block: 'center' }); });
    }
    if (st.newId) setTimeout(() => { st.newId = null; }, 3000);
  }, tick, renderList, qualModal };
})();
