/* Página "Novo relatório": conversa à esquerda, pedido em blocos à direita.
   A conversa e os blocos editam o mesmo objeto (spec). Tudo o que aparece (frase, bases,
   prévia, consulta) é derivado dele pelo ENGINE. */
(function () {
  const E = window.ENGINE;
  const { icon, esc } = UI;
  let seq = 0;
  const nid = () => 'm' + (++seq);

  function fresh() {
    return { spec: E.empty(), msgs: [], tab: 'blocos', sheet: 0, pop: null, flash: [], draft: '', busy: false, sumV: 0, askN: 0, from: null, started: false, builderOn: false, enter: false, heroAnim: true, thinking: [] };
  }
  const C = () => APP.state.chat || (APP.state.chat = fresh());
  const started = (c) => c.started || c.msgs.some((m) => m.role === 'user');
  const pendingAsk = (c) => c.msgs.find((m) => m.kind === 'ask' && !m.done);
  const TRACK = ['medida', 'foco', 'publicos', 'ufs', 'municipio', 'etapa', 'anos', 'comparar', 'escolas', 'agrupar', 'abrir', 'filtro', 'cruzar', 'saida'];
  function diffKeys(a, b) {
    const out = [];
    TRACK.forEach((k) => { if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) out.push(k === 'municipio' ? 'ufs' : k); });
    return [...new Set(out)];
  }
  const tok = (k, txt) => `<span class="tok" data-fam="${E.SLOT[k].fam}" data-tok="${k}">${esc(txt)}</span>`;
  const labelsOf = (s, k) => E.pills(s, k).map((p) => p.label).join(', ');

  /* ---------- Turno do agente ---------- */
  /* Turno do agente: mostra o estado "pensando" com etapas e depois responde */
  function agentStep(ctx) {
    const c = C();
    ctx = ctx || {};
    c.thinking = ctx.firstTurn ? ['Lendo o seu pedido', 'Procurando nas bases da PADI', 'Montando os blocos']
      : ctx.notUnderstood ? ['Lendo o seu pedido']
      : ctx.source === 'chat' ? ['Lendo a mudança', 'Atualizando o pedido'] : ['Atualizando o pedido'];
    c.busy = true; APP.render();
    setTimeout(() => {
      c.busy = false;
      runAgent(ctx);
      APP.render();
    }, ctx.firstTurn ? 1700 : ctx.fast ? 600 : 1000);
  }

  function runAgent(ctx) {
    const c = C();
    const push = (m) => c.msgs.push(Object.assign({ id: nid() }, m));
    if (ctx.notUnderstood) {
      push({ role: 'agent', kind: 'text', html: `<p>Não consegui ligar isso a nenhuma parte do pedido.</p><p>Tente dizer <b>o que medir</b>, <b>de quem</b>, <b>onde</b> e <b>quando</b>. Por exemplo: “NPS dos professores de MT em 2025, por regional”.${c.builderOn ? ' Ou mude direto nos blocos ao lado.' : ''}</p>` });
      return;
    }
    (ctx.notes || []).forEach((n) => push({ role: 'agent', kind: 'note', html: esc(n) }));
    const qs = E.questions(c.spec);
    // O painel de blocos só aparece depois que o agente entendeu algo do primeiro pedido
    if (!c.builderOn && TRACK.some((k) => E.has(c.spec, k)) || (!c.builderOn && c.spec._amb.length)) { c.builderOn = true; c.enter = true; }
    if (ctx.firstTurn) {
      const got = E.SLOTS.filter((sl) => E.visible(c.spec, sl) && E.has(c.spec, sl.key) && !c.spec._assumed.includes(sl.key)).map((sl) => tok(sl.key, labelsOf(c.spec, sl.key)));
      if (c.spec._amb.includes('sp')) got.push(tok('ufs', 'São Paulo'));
      if (c.spec._amb.includes('detrator')) got.push(tok('medida', 'escolas detratoras em ' + c.spec._ambFoco));
      const n = qs.length;
      push({ role: 'agent', kind: 'text', html: `<p>Entendi: ${E.joinE(got)}.</p>` + (n ? `<p>Para montar sem erro, preciso tirar ${n === 1 ? 'uma dúvida' : n + ' dúvidas'}. Já fui colocando o que entendi nos blocos ao lado.</p>` : '') });
    } else if (ctx.source === 'chat' && (ctx.changed || []).length) {
      push({ role: 'agent', kind: 'text', html: `<p>Anotado: ${ctx.changed.filter((k) => E.SLOT[k]).map((k) => `${tok(k, E.SLOT[k].kw)} ${esc(labelsOf(c.spec, k) || 'removido')}`).join('; ')}.</p>` });
    }
    if (qs.length) {
      if (!started(c) || pendingAsk(c)) return;
      c.askN += 1;
      push({ role: 'agent', kind: 'ask', q: qs[0], sel: [], done: false, idx: c.askN, total: c.askN + qs.length - 1 });
      return;
    }
    // Pedido completo: preenche os padrões e mostra o resumo
    E.applyDefaults(c.spec);
    if (!started(c) && ctx.source === 'blocos' && c.sumV === 0) c.started = true;
    // Edições seguidas nos blocos trocam o último resumo em vez de empilhar cartões
    const last = [...c.msgs].reverse().find((m) => m.role !== 'sys');
    if (ctx.source === 'blocos' && last && last.kind === 'summary' && !last.sent) c.msgs = c.msgs.filter((m) => m !== last);
    else c.msgs.forEach((m) => { if (m.kind === 'summary' && !m.sent) m.old = true; });
    c.sumV += 1; c.askN = 0;
    if (!(ctx.source === 'blocos' && last && last.kind === 'summary')) {
      const assumed = c.spec._assumed.filter((k) => E.visible(c.spec, E.SLOT[k]));
      const intro = c.sumV === 1 ? '<p>Pronto. Este é o pedido que entendi. Confira a frase, as bases e a prévia da planilha antes de gerar.</p>'
        : ctx.source === 'blocos' ? '<p>Atualizei o resumo com a sua mudança.</p>' : '<p>Pronto, resumo atualizado.</p>';
      const ass = assumed.length && c.sumV === 1 ? `<p>Como você não disse, assumi ${E.joinE(assumed.map((k) => tok(k, labelsOf(c.spec, k))))}. Dá para trocar nos blocos.</p>` : '';
      push({ role: 'agent', kind: 'text', html: intro + ass });
    }
    push({ role: 'agent', kind: 'summary', spec: E.clone(c.spec), v: c.sumV, old: false, sent: false });
  }

  /* ---------- Entradas do usuário ---------- */
  function userSend(text) {
    const c = C();
    text = (text || '').trim();
    if (!text || c.busy) return;
    const firstTurn = !c.msgs.some((m) => m.kind === 'ask' || m.kind === 'summary');
    c.msgs.push({ id: nid(), role: 'user', kind: 'text', text });
    c.draft = '';
    const res = E.parse(text, c.spec);
    const changed = diffKeys(c.spec, res.spec);
    const ambChanged = JSON.stringify(c.spec._amb) !== JSON.stringify(res.spec._amb);
    if (!changed.length && !ambChanged && !res.notes.length) { agentStep({ notUnderstood: true }); return; }
    const pend = pendingAsk(c);
    if (pend) {
      const still = E.questions(res.spec).some((q) => q.id === pend.q.id);
      pend.done = true;
      if (still) { pend.answer = 'Pergunta repetida abaixo'; pend.skipped = true; c.askN -= 1; } else { pend.answer = text; pend.via = 'pela conversa'; }
    }
    c.spec = res.spec; c.flash = changed;
    agentStep({ source: 'chat', changed: firstTurn ? [] : changed, notes: res.notes, firstTurn });
  }

  function answerAsk(msg, vals, labelTxt) {
    const c = C();
    const before = c.spec;
    c.spec = E.answer(c.spec, msg.q, vals);
    msg.done = true; msg.sel = vals; msg.justDone = true; msg.picking = false;
    msg.answer = labelTxt || msg.q.options.filter((o) => vals.map(String).includes(String(o.v))).map((o) => o.label).join(', ');
    c.flash = diffKeys(before, c.spec);
    agentStep({ source: 'ask', fast: true });
  }

  /* Mudança feita direto num bloco */
  function applyEdit(key, vals) {
    const c = C();
    let s = E.clone(c.spec);
    const slot = E.SLOT[key];
    if (key === 'ufs') {
      s._amb = s._amb.filter((a) => a !== 'sp');
      if (vals.includes('capital')) { s.ufs = ['SP']; s.municipio = 'São Paulo'; s._touched = (s._touched || []).concat('ufs'); s = E.normalize(s); }
      else { s.municipio = null; s = E.setValue(s, 'ufs', vals); }
    } else if (key === 'medida' && s._amb.includes('detrator')) {
      const f = s._ambFoco; s._amb = s._amb.filter((a) => a !== 'detrator'); delete s._ambFoco;
      s = E.setValue(s, 'medida', vals[0]);
      if (['notas', 'alternativas'].includes(s.medida)) s.foco = f;
      s.filtro = s.medida === 'nps' ? 'nps-negativo' : 'criticas';
      if (!s.agrupar) s.agrupar = 'escola';
      s = E.normalize(s);
    } else s = E.setValue(s, key, slot.multi ? vals : vals[0]);
    const changed = diffKeys(c.spec, s);
    c.spec = s; c.flash = changed.length ? changed : [key]; c.pop = null;
    if (changed.length) c.msgs.push({ id: nid(), role: 'sys', kind: 'text', html: `${icon('flow')}Você trocou <b>${esc(slot.kw)}</b> nos blocos: ${esc(labelsOf(s, key) || 'removido')}` });
    const pend = pendingAsk(c);
    if (pend && !E.questions(s).some((q) => q.id === pend.q.id)) { pend.done = true; pend.answer = labelsOf(s, pend.q.slot || (pend.q.amb === 'sp' ? 'ufs' : 'medida')); pend.via = 'nos blocos'; }
    if (!started(c) && !E.complete(s)) { APP.render(); return; }
    if (pendingAsk(c)) { APP.render(); return; }
    agentStep({ source: 'blocos', fast: true });
  }

  function confirm() {
    const c = C();
    if (!E.complete(c.spec)) return;
    E.applyDefaults(c.spec);
    const last = [...c.msgs].reverse().find((m) => m.kind === 'summary' && !m.old);
    if (last) last.sent = true;
    c.msgs.forEach((m) => { if (m.kind === 'summary' && m !== last) m.old = true; });
    c.msgs.push({ id: nid(), role: 'sys', kind: 'text', html: `${icon('checkmark--filled')}Pedido enviado para a fila de processamento` });
    c.sent = true;
    APP.submit(E.clone(c.spec), c.draftId); // rascunho confirmado vira o próprio relatório
  }

  /* ---------- Rascunho: guarda os blocos e a conversa para continuar depois ---------- */
  /* Andamento do pedido: quantos blocos obrigatórios já têm valor e quantas dúvidas faltam */
  function progressOf(s) {
    const qs = E.questions(s);
    const req = E.SLOTS.filter((sl) => sl.req && E.visible(s, sl) && sl.def === undefined);
    const filled = req.filter((sl) => E.has(s, sl.key) && !(sl.key === 'ufs' && s._amb.includes('sp')) && !(sl.key === 'medida' && s._amb.includes('detrator'))).length;
    return { req: req.length, filled, faltam: qs.length };
  }
  const sig = (c) => JSON.stringify(c.spec) + '|' + c.msgs.length;
  const isDraft = (c) => { const r = c.draftId && APP.find(c.draftId); return !!(r && r.status === 'rascunho'); };
  const dirty = (c) => !isDraft(c) || sig(c) !== c.savedSig;
  /* Há trabalho em Novo relatório que se perderia ao abrir outro pedido */
  function hasUnsaved() { const c = APP.state.chat; return !!(c && c.builderOn && !c.sent && dirty(c)); }

  function saveDraft(opts) {
    const c = C();
    if (c.busy || !c.builderOn) return;
    const now = new Date().toISOString();
    const chat = { msgs: E.clone(c.msgs), sumV: c.sumV, askN: c.askN, from: c.from };
    let r = isDraft(c) ? APP.find(c.draftId) : null;
    if (r) {
      Object.assign(r, { spec: E.clone(c.spec), chat, editadoEm: now });
      APP.store.reports.splice(APP.store.reports.indexOf(r), 1); // editado agora: sobe para o topo da lista
    } else {
      r = { id: 'd' + Date.now(), status: 'rascunho', fav: false, criadoEm: now, editadoEm: now, geradoEm: null, spec: E.clone(c.spec), chat };
      c.draftId = r.id;
    }
    APP.store.reports.unshift(r);
    APP.save();
    c.savedSig = sig(c); c.savedAt = now; c.savedPop = Date.now();
    if (!(opts && opts.silent)) {
      UI.toast('<b>Rascunho salvo</b>Fica em Meus relatórios para você continuar de onde parou.', { label: 'Ver', fn: () => { APP.state.reps.filtro = 'rasc'; location.hash = '#/relatorios'; } });
      APP.render();
    }
  }

  /* Abrir um rascunho de Meus relatórios: volta a conversa e os blocos como estavam */
  function resume(rep) {
    const c = fresh();
    const ch = rep.chat || {};
    c.spec = E.normalize(E.clone(rep.spec));
    c.msgs = E.clone(ch.msgs || []);
    c.msgs.forEach((m) => { m.seen = true; m.justDone = false; m.picking = false; });
    Object.assign(c, { sumV: ch.sumV || 0, askN: ch.askN || 0, from: ch.from || null, started: true, builderOn: true, enter: true, heroAnim: false, draftId: rep.id });
    seq = Math.max(seq, ...c.msgs.map((m) => Number(String(m.id).slice(1)) || 0));
    const p = progressOf(c.spec);
    const falta = pendingAsk(c) ? 'responda a dúvida acima para seguir' : p.faltam ? `falta${p.faltam > 1 ? 'm' : ''} ${p.faltam} ${p.faltam > 1 ? 'dúvidas' : 'dúvida'}` : 'o pedido está pronto para gerar';
    c.msgs.push({ id: nid(), role: 'sys', kind: 'text', html: `${icon('edit')}Rascunho retomado, salvo em ${UI.fmtDate(rep.editadoEm)} às ${UI.fmtTime(rep.editadoEm)}: ${falta}` });
    c.savedSig = sig(c); c.savedAt = rep.editadoEm;
    APP.state.chat = c;
  }

  /* Abrir um relatório existente como ponto de partida */
  function startFrom(rep) {
    const c = fresh();
    c.spec = E.normalize(E.clone(rep.spec)); c.spec._assumed = []; c.spec._amb = [];
    c.from = { id: rep.id, title: E.title(rep.spec) };
    c.started = true; c.sumV = 1; c.builderOn = true; c.enter = true;
    c.msgs.push({ id: nid(), role: 'agent', kind: 'text', html: `<p>Abri <b>${esc(c.from.title)}</b> como ponto de partida. O original continua em Meus relatórios.</p><p>Os blocos ao lado já estão montados. Mude direto num bloco ou me diga o que ajustar, por exemplo “troca para 2025 contra a média Brasil” ou “inclui a equipe gestora”.</p>` });
    c.msgs.push({ id: nid(), role: 'agent', kind: 'summary', spec: E.clone(c.spec), v: 1, old: false, sent: false });
    APP.state.chat = c;
  }

  /* ---------- Desenho ---------- */
  function msgHTML(m, c) {
    const nw = m.seen ? '' : 'new';
    if (m.role === 'user') return `<div class="msg user ${nw}"><div class="msg-txt">${esc(m.text)}</div></div>`;
    if (m.role === 'sys') return `<div class="msg sys ${nw}"><div class="msg-txt">${m.html}</div></div>`;
    let body = '';
    if (m.kind === 'text') body = `<div class="msg-txt">${m.html}</div>`;
    if (m.kind === 'note') body = `<div class="agent-note">${icon('information')}<span>${m.html}</span></div>`;
    if (m.kind === 'ask') body = askHTML(m);
    if (m.kind === 'summary') body = summaryHTML(m, c);
    return `<div class="msg agent ${nw} ${m.kind === 'text' ? 'is-text' : ''}"><span class="av" aria-hidden="true">${icon('ai-generate')}</span><div class="msg-body">${body}</div></div>`;
  }

  function askHTML(m) {
    const q = m.q;
    const hd = `<div class="ask-hd"><span class="ask-chip ${q.amb ? 'amb' : ''}">${esc(q.amb ? 'Ambiguidade' : q.head)}</span><span>Dúvida ${m.idx} de ${Math.max(m.idx, m.total)}</span></div>`;
    if (m.done) {
      return `<div class="ask done ${m.justDone ? 'just-done' : ''}" data-fam="${q.fam}">${hd}<div class="ask-q">${esc(q.title)}</div>
        <div class="ask-answer">${m.skipped ? `<span class="muted">${esc(m.answer)}</span>` : `${icon('checkmark')}<b>${esc(m.answer)}</b>${m.via ? `<span class="muted">(${esc(m.via)})</span>` : ''}`}</div></div>`;
    }
    const opts = q.options.map((o, i) => Object.assign({}, o, { label: o.label }));
    return `<div class="ask ${m.picking ? 'picking' : ''}" data-fam="${q.fam}" data-msg="${m.id}">${hd}
      <div class="ask-q">${esc(q.title)}</div>${q.help ? `<div class="ask-help">${esc(q.help)}</div>` : ''}
      ${UI.optionsHTML(opts, m.sel, q.multi, `data-msg="${m.id}" data-opt`)}
      <div class="ask-ft"><label class="ask-other">${icon('edit')}<input data-other="${m.id}" placeholder="Outra resposta: escreva e tecle Enter" aria-label="Outra resposta"></label>
      ${q.multi ? `<button class="btn btn-primary btn-sm" data-act="ask-ok" data-msg="${m.id}" ${m.sel.length ? '' : 'disabled'}>Responder${icon('arrow--right')}</button>` : ''}</div></div>`;
  }

  function summaryHTML(m, c) {
    const s = m.spec;
    const col = E.columns(s);
    return `<div class="sum ${m.old ? 'old' : ''} ${m.sent ? 'sent' : ''}">
      <div class="sum-hd">${icon('task')}Resumo do pedido<span class="spacer"></span>${m.old ? 'Substituído por uma versão mais nova' : m.sent ? 'Enviado para a fila' : 'Versão ' + m.v}</div>
      <div class="sum-body">${UI.sentenceHTML(s)}${UI.badgesHTML(s)}
        <div class="sum-meta"><span>${icon('table')}≈ ${E.nf0.format(col.rows)} linhas</span><span>${col.sheets[0].cols.length} colunas</span><span>${col.sheets.length} ${col.sheets.length > 1 ? 'abas' : 'aba'}</span><span>${icon('time')}pronto em cerca de 1 minuto</span></div>
        ${m.old ? '' : UI.checksHTML(s)}</div>
      <div class="sum-ft"><button class="btn btn-primary" data-act="confirm">Confirmar e gerar${icon('arrow--right')}</button>
        <button class="btn btn-secondary" data-act="adjust">Ajustar nos blocos${icon('flow')}</button><span class="spacer"></span>
        <button class="btn btn-ghost" data-act="change">Pedir mudança</button></div></div>`;
  }

  /* Tela inicial: só o campo do pedido, em destaque, e exemplos. Os blocos entram depois. */
  function heroHTML(c) {
    return `<section class="hero ${c.heroAnim ? 'enter' : ''}" aria-label="Novo pedido">
      <div class="hero-in">
        <span class="hero-av" aria-hidden="true">${icon('ai-generate', 'icon-24')}</span>
        <h1>Que relatório você precisa?</h1>
        <p class="lead">Descreva como pediria a um colega do time de dados. Eu tiro as dúvidas, monto o pedido e mostro um resumo para você conferir antes de gerar a planilha.</p>
        <div class="composer"><div class="composer-box"><textarea id="composer" rows="3" placeholder="Ex.: NPS dos estudantes de Mato Grosso em 2025, comparando com 2024, uma linha por regional" aria-label="Descreva o relatório">${esc(c.draft)}</textarea>
          <button class="send" data-act="send" aria-label="Enviar" ${c.draft.trim() ? '' : 'disabled'}>${icon('send--alt', 'icon-20')}</button></div>
          <div class="composer-hint"><span>Enter envia · Shift+Enter quebra a linha</span><span>Protótipo sem IA: entende por palavras-chave</span></div></div>
        <div class="examples-lbl">Ou utilize os exemplos:</div>
        <div class="examples">${DATA.EXEMPLOS.map((x) =>
          `<button class="example" data-example="${esc(x.txt)}">${icon('chat')}<span>${esc(x.txt)}</span>${icon('arrow--right')}</button>`).join('')}</div>
      </div></section>`;
  }

  function colLetter(i) { let s = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; }
  function previewHTML(c) {
    const s = c.spec;
    if (!s.medida) return `<div class="empty-state">${icon('table', 'icon-24')}<h3>A prévia aparece quando o pedido tiver o que medir</h3><p>Ela mostra as colunas e as abas da planilha que você vai receber.</p></div>`;
    const col = E.columns(s);
    const i = Math.min(c.sheet, col.sheets.length - 1);
    const sh = col.sheets[i];
    let body = '';
    if (sh.meta) {
      const rows = [['Pedido', E.sentenceText(s)], ['Bases', E.bases(s).map((b) => b.label).join(' · ')], ['Pontos de atenção', E.checks(s).map((x) => x.t).join(' ') || 'Nenhum'],
        ['Gerado em', 'data e hora do processamento'], ['Observação', 'Protótipo com dados fictícios']];
      body = `<table class="sheet"><thead><tr><th></th><th>A</th><th>B</th></tr></thead><tbody>${rows.map((r, k) => `<tr><td class="rn">${k + 1}</td><td class="meta-k">${esc(r[0])}</td><td class="meta-v">${esc(r[1])}</td></tr>`).join('')}</tbody></table>`;
    } else {
      const sample = E.sampleRows(s, sh, 6, 'prev');
      const rest = col.rows - sample.length;
      body = `<table class="sheet"><thead><tr><th></th>${sh.cols.map((_, k) => `<th>${colLetter(k)}</th>`).join('')}</tr></thead><tbody>
        <tr class="colh"><td class="rn">1</td>${sh.cols.map((h) => `<td>${esc(h)}</td>`).join('')}</tr>
        ${sample.map((r, k) => `<tr><td class="rn">${k + 2}</td>${r.map((v) => `<td class="${/^[−+\-\d▲▼●]/.test(v) && !/^Escola/.test(v) ? 'num' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}
        ${rest > 0 ? `<tr class="more"><td class="rn">…</td><td colspan="${sh.cols.length}">mais ${E.nf0.format(rest)} linhas</td></tr>` : ''}</tbody></table>`;
    }
    return `<div class="sheet-info"><span><b>≈ ${E.nf0.format(col.rows)}</b> linhas</span><span><b>${col.sheets[0].cols.length}</b> colunas na primeira aba</span><span><b>${col.sheets.length}</b> abas</span><span>${icon('document')} ${esc(slug(E.title(s)))}.xlsx</span></div>
      <div class="sheet-wrap"><div class="sheet-scroll">${body}</div>
      <div class="sheet-tabs" role="tablist">${col.sheets.map((x, k) => `<button data-sheet="${k}" aria-pressed="${k === i}">${esc(x.name)}</button>`).join('')}</div></div>
      <p class="muted" style="font-size:var(--fs-xs);margin-top:8px">Valores fictícios, só para mostrar o formato. A aba “Sobre o relatório” leva a frase do pedido e as bases junto com o arquivo.</p>`;
  }
  const slug = (t) => E.norm(t).trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function sqlHTML(c) {
    return UI.sqlHTML(c.spec, 'Consulta ilustrativa gerada a partir dos blocos. Serve para o time de dados auditar o pedido; quem pede não precisa ler. Tabelas com os nomes do lake da PADI.');
  }

  function builderBody(c) {
    if (c.tab === 'previa') return previewHTML(c);
    if (c.tab === 'consulta') return sqlHTML(c);
    const s = c.spec;
    return UI.blocksHTML(s, { flash: c.flash });
  }

  /* Salvar rascunho: ativo mesmo com blocos incompletos; depois de salvo mostra a hora até haver mudança */
  function draftBtnHTML(c) {
    const saved = isDraft(c) && !dirty(c);
    const pop = saved && Date.now() - (c.savedPop || 0) < 1500;
    const note = saved ? `<span class="draft-note ok ${pop ? 'popping' : ''}">${icon('checkmark')}Salvo às ${UI.fmtTime(c.savedAt)}</span>`
      : isDraft(c) ? `<span class="draft-note">Alterações não salvas</span>` : '';
    return `<span class="draft-save">${note}<button class="btn btn-secondary" data-act="save-draft" ${saved || c.busy ? 'disabled' : ''} title="${saved ? 'Nada mudou desde o último salvamento' : 'Guarda o pedido em Meus relatórios para continuar depois'}">Salvar rascunho${icon('edit')}</button></span>`;
  }

  function footerHTML(c) {
    const s = c.spec;
    const { req, filled, faltam } = progressOf(s);
    if (!faltam) {
      const col = E.columns(E.applyDefaults(E.clone(s)));
      if (!c.wasReady) c.readyAt = Date.now();
      c.wasReady = true;
      const pop = Date.now() - (c.readyAt || 0) < 2200; // o destaque sobrevive aos redesenhos dos próximos 2 s
      return `<div class="bld-status ok ${pop ? 'popping' : ''}">${icon('checkmark--filled', 'icon-20')}<span><b>Pronto para gerar</b> · ≈ ${E.nf0.format(col.rows)} linhas</span></div><span class="spacer"></span>
        <span class="bld-actions">${draftBtnHTML(c)}<button class="btn btn-primary ${pop ? 'ready' : ''}" data-act="confirm">Confirmar e gerar${icon('arrow--right')}</button></span>`;
    }
    c.wasReady = false;
    return `<div class="bld-status"><span class="progress-seg" aria-hidden="true" title="${filled} de ${req}">${Array.from({ length: req }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('')}</span>
      <span>${filled} de ${req} blocos · <b>falta${faltam > 1 ? 'm' : ''} ${faltam}</b></span></div><span class="spacer"></span>
      <span class="bld-actions">${draftBtnHTML(c)}<button class="btn btn-primary" disabled title="Complete os blocos para gerar">Confirmar e gerar${icon('arrow--right')}</button></span>`;
  }

  function popHTML(c) {
    const p = c.pop; if (!p) return '';
    const s = c.spec, slot = E.SLOT[p.key];
    let opts = E.optsOf(s, p.key);
    if (p.key === 'ufs') opts = [{ v: 'capital', label: 'Só o município de São Paulo', desc: 'Capital, ' + E.nf0.format(DATA.ESCOLAS_CAPITAL_SP) + ' escolas' }].concat(opts);
    const multi = !!slot.multi && !(p.key === 'ufs' && p.sel.includes('capital'));
    const pos = `top:${p.y}px;${p.up ? 'transform:translateY(-100%)' : ''}`;
    const canClear = !slot.req && E.has(s, p.key) && !(p.key === 'filtro' && s.filtro === 'todas');
    const enter = !p.shown; p.shown = true;
    return `<div class="pop ${enter ? 'enter' : ''} ${p.up ? 'up' : ''}" data-fam="${slot.fam}" style="left:${p.x}px;${pos}" role="dialog" aria-label="${esc(slot.kw)}">
      <div class="pop-hd">${esc(typeof slot.q === 'function' ? slot.q(s) : slot.q)}</div>${slot.help ? `<div class="pop-help">${esc(slot.help)}</div>` : ''}
      ${UI.optionsHTML(opts, p.sel, multi || (slot.multi && p.key === 'ufs'), 'data-popopt')}
      <div class="pop-ft">${canClear ? '<button class="btn btn-ghost btn-sm" data-act="pop-clear">Remover</button>' : ''}<span class="spacer"></span>
        <button class="btn btn-secondary btn-sm" data-act="pop-cancel">Cancelar</button>${slot.multi ? '<button class="btn btn-primary btn-sm" data-act="pop-ok">Aplicar</button>' : ''}</div></div>`;
  }

  function render() {
    const c = C();
    const tabs = [['blocos', 'Blocos', 'flow'], ['previa', 'Prévia', 'table'], ['consulta', 'Consulta', 'sql']];
    if (!c.msgs.length && !c.busy) return heroHTML(c);
    const view = c.view || 'chat';
    /* Em telas estreitas a conversa e os blocos dividem o mesmo espaço: um seletor alterna entre eles */
    const sw = c.builderOn ? `<div class="ws-switch" role="group" aria-label="Mostrar">${[['chat', 'Conversa', 'chat'], ['bld', 'Blocos', 'flow']].map(([id, nome, ic]) =>
      `<button data-view="${id}" aria-pressed="${view === id}">${icon(ic)}${nome}${id === 'bld' && c.flash.length && view !== 'bld' ? '<span class="ws-dot" aria-label="atualizado"></span>' : ''}</button>`).join('')}</div>` : '';
    return `${sw}<div class="workspace ${c.builderOn ? 'v-' + view : 'solo'}" id="workspace" style="${c.builderOn ? splitStyle() : ''}">
      <section class="card chat" aria-label="Conversa com o agente">
        <div class="panel-hd"><span class="ttl">${icon('chat')}Conversa</span>${isDraft(c) ? `<span class="draft-tag">${icon('edit')}Editando rascunho</span>` : ''}${c.from ? `<span class="muted" style="font-size:var(--fs-sm)">a partir de ${esc(c.from.title)}</span>` : ''}<span class="spacer"></span>
          <button class="btn btn-ghost btn-sm" data-act="reset">Novo pedido${icon('add')}</button></div>
        <div class="chat-log" id="chat-log">${c.msgs.map((m) => msgHTML(m, c)).join('')}
          ${c.busy ? `<div class="msg agent thinking-row"><span class="av live">${icon('ai-generate')}</span><div class="msg-body"><span class="thinking" role="status"><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span><span class="shimmer" data-think="0">${esc(c.thinking[0] || 'Pensando')}</span></span></div></div>` : ''}</div>
        <div class="composer"><div class="composer-box"><textarea id="composer" rows="2" placeholder="${started(c) ? 'Responda, ou diga o que mudar. Ex.: inclui a equipe gestora' : 'Ex.: NPS dos estudantes de MT em 2025, por regional'}" aria-label="Mensagem para o agente">${esc(c.draft)}</textarea>
          <button class="send" data-act="send" aria-label="Enviar" ${c.draft.trim() && !c.busy ? '' : 'disabled'}>${icon('send--alt', 'icon-20')}</button></div>
          <div class="composer-hint"><span>Enter envia · Shift+Enter quebra a linha</span><span>Protótipo sem IA: entende por palavras-chave</span></div></div>
      </section>
      ${c.builderOn ? `<div class="ws-resizer" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Redimensionar a conversa e a estrutura do relatório" aria-valuemin="${SPLIT_MIN}" aria-valuemax="${SPLIT_MAX}" aria-valuenow="${Math.round(100 - split)}" aria-valuetext="Estrutura com ${Math.round(100 - split)}% da largura" title="Arraste para mudar a largura. Duplo clique volta ao padrão."><span class="grip" aria-hidden="true"></span></div>
      <section class="card bld ${c.enter ? 'enter' : ''}" aria-label="Estrutura do relatório">
        <div class="panel-hd"><span class="ttl">${icon('flow')}Estrutura do relatório</span><span class="spacer"></span>
          <div class="line-tabs bld-tabs">${tabs.map(([id, nome, ic]) => `<button data-tab="${id}" aria-pressed="${c.tab === id}">${icon(ic)}${nome}</button>`).join('')}</div></div>
        <div class="bld-body ${c.tabAnim ? 'swap' : ''}" id="bld-body">${builderBody(c)}${c.tab === 'blocos' ? popHTML(c) : ''}</div>
        <div class="bld-ft">${footerHTML(c)}</div>
      </section>` : ''}</div>`;
  }

  /* ---------- Divisor entre a conversa e a estrutura do relatório ----------
     split = % da largura que fica com a conversa. A estrutura pode crescer até ocupar 70% da tela. */
  const SPLIT_KEY = 'agente-relatorios-split', SPLIT_DEF = 58, SPLIT_MIN = 30, SPLIT_MAX = 70;
  const CHAT_MIN = 320, BLD_MIN = 380;
  let split = SPLIT_DEF;
  try { const v = Number(localStorage.getItem(SPLIT_KEY)); if (v >= 100 - SPLIT_MAX && v <= 100 - SPLIT_MIN) split = v; } catch (e) { /* sem storage */ }
  const splitStyle = () => `--ws-chat:${split}fr;--ws-bld:${100 - split}fr`;
  function setSplit(v, persist) {
    const ws = document.getElementById('workspace');
    const w = ws ? ws.clientWidth : 1200;
    const lo = Math.max(100 - SPLIT_MAX, CHAT_MIN / w * 100), hi = Math.min(100 - SPLIT_MIN, 100 - BLD_MIN / w * 100);
    split = Math.round(Math.max(lo, Math.min(hi, v)) * 10) / 10;
    if (ws) {
      ws.style.setProperty('--ws-chat', split + 'fr'); ws.style.setProperty('--ws-bld', (100 - split) + 'fr');
      const r = ws.querySelector('.ws-resizer');
      if (r) { r.setAttribute('aria-valuenow', Math.round(100 - split)); r.setAttribute('aria-valuetext', `Estrutura com ${Math.round(100 - split)}% da largura`); }
    }
    if (persist) { try { localStorage.setItem(SPLIT_KEY, String(split)); } catch (e) { /* sem storage */ } }
  }
  document.addEventListener('pointerdown', (e) => {
    const h = e.target.closest && e.target.closest('.ws-resizer');
    if (!h || e.button !== 0) return;
    e.preventDefault();
    const ws = document.getElementById('workspace');
    const box = ws.getBoundingClientRect();
    document.body.classList.add('resizing'); h.classList.add('dragging');
    if (C().pop) { C().pop = null; APP.render(); }
    const move = (ev) => setSplit((ev.clientX - box.left) / box.width * 100);
    const up = () => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
      document.body.classList.remove('resizing');
      const hh = document.querySelector('.ws-resizer'); if (hh) hh.classList.remove('dragging');
      setSplit(split, true);
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
  });
  document.addEventListener('dblclick', (e) => { if (e.target.closest && e.target.closest('.ws-resizer')) setSplit(SPLIT_DEF, true); });
  document.addEventListener('keydown', (e) => {
    if (!e.target.classList || !e.target.classList.contains('ws-resizer')) return;
    const step = e.shiftKey ? 10 : 3;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setSplit(split - step, true); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setSplit(split + step, true); }
    if (e.key === 'Home') { e.preventDefault(); setSplit(0, true); }
    if (e.key === 'End') { e.preventDefault(); setSplit(100, true); }
    if (e.key === 'Enter') { e.preventDefault(); setSplit(SPLIT_DEF, true); }
  });

  /* Depois de desenhar: rolagem do chat, foco e fim do destaque dos blocos */
  let lastLen = -1, lastBusy = false, keepFocus = false, bldScroll = 0, chatScroll = 0;
  function before() {
    const a = document.activeElement;
    keepFocus = a && a.id === 'composer';
    const b = document.getElementById('bld-body'); if (b) bldScroll = b.scrollTop;
    const l = document.getElementById('chat-log'); if (l) chatScroll = l.scrollTop;
  }
  function after() {
    const c = C();
    const log = document.getElementById('chat-log');
    const grew = c.msgs.length !== lastLen || c.busy !== lastBusy;
    if (log) log.scrollTop = grew ? log.scrollHeight : chatScroll;
    lastLen = c.msgs.length; lastBusy = c.busy;
    const b = document.getElementById('bld-body'); if (b) b.scrollTop = bldScroll;
    if (c._scrollTo) {
      const el = document.querySelector(`.blk[data-slot="${c._scrollTo}"]`);
      if (el && b) b.scrollTop = Math.max(0, el.offsetTop - 80);
      delete c._scrollTo;
    }
    if (keepFocus) { const t = document.getElementById('composer'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
    if (c.flash.length) setTimeout(() => { c.flash = []; }, 0);
    if (c.enter) setTimeout(() => { c.enter = false; }, 0);
    if (!c.msgs.length) { const t = document.getElementById('composer'); if (t) t.focus(); }
    animateNew(c);
    c.heroAnim = false; c.tabAnim = false;
    c.msgs.forEach((m) => { m.justDone = false; });
  }

  /* Entrada das mensagens novas em sequência: o texto do agente aparece palavra a palavra,
     as opções e os trechos do resumo entram em cascata depois do texto. */
  function streamWords(root, t) {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
            const sp = document.createElement('span'); sp.className = 'w'; sp.style.setProperty('--d', t + 'ms'); sp.textContent = w;
            frag.appendChild(sp); t += 26;
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) {
          if (n.classList.contains('tok') || n.tagName === 'B') { n.classList.add('w'); n.style.setProperty('--d', t + 'ms'); t += 70; } else walk(n);
        }
      });
    };
    walk(root);
    return t;
  }
  function animateNew(c) {
    let t = 0;
    document.querySelectorAll('#chat-log .msg.new').forEach((el) => {
      el.style.setProperty('--d', t + 'ms');
      if (el.classList.contains('user') || el.classList.contains('sys')) { t += 140; return; }
      const txt = el.querySelector('.msg-txt');
      if (txt) { t = streamWords(txt, t + 120) + 140; return; }
      const items = el.querySelectorAll('.opt, .ask-ft, .sum .tok, .sum .base-badge, .sum-meta, .sum .chk, .sum-ft');
      items.forEach((o, i) => o.style.setProperty('--d', (t + 220 + i * 55) + 'ms'));
      t += 260 + items.length * 55;
    });
    c.msgs.forEach((m) => { m.seen = true; });
  }

  /* ---------- Eventos ---------- */
  const onPage = () => APP.state.page === 'novo';
  function openPop(key, anchor) {
    const c = C();
    const body = document.getElementById('bld-body');
    const r = anchor.getBoundingClientRect(), br = body.getBoundingClientRect();
    const w = Math.min(340, body.clientWidth - 16);
    const x = Math.max(8, Math.min(r.left - br.left, body.clientWidth - w - 8));
    const up = r.bottom - br.top > body.clientHeight * 0.55;
    const y = up ? r.top - br.top + body.scrollTop - 6 : r.bottom - br.top + body.scrollTop + 6;
    const s = c.spec;
    let sel = Array.isArray(s[key]) ? s[key].slice() : (s[key] != null ? [s[key]] : []);
    if (key === 'ufs' && s.municipio) sel = ['capital'];
    c.pop = { key, x, y, up, sel };
    APP.render();
  }

  document.addEventListener('click', (e) => {
    if (!onPage()) return;
    const c = C();
    const t = e.target;
    const ex = t.closest('[data-example]');
    if (ex) { userSend(ex.dataset.example); return; }
    const act = t.closest('[data-act]');
    const a = act && act.dataset.act;
    if (a === 'send') { userSend(document.getElementById('composer').value); return; }
    if (a === 'reset') { APP.state.chat = fresh(); APP.render(); return; }
    if (a === 'confirm') { confirm(); return; }
    if (a === 'save-draft') { saveDraft(); return; }
    if (a === 'adjust') { c.tab = 'blocos'; c.view = 'bld'; c.flash = E.SLOTS.map((x) => x.key); APP.render(); return; }
    if (a === 'change') { const ta = document.getElementById('composer'); ta.placeholder = 'Diga o que mudar. Ex.: troca para 2023 e 2025; inclui a equipe gestora; por regional'; ta.focus(); return; }
    if (a === 'ask-ok') { const m = c.msgs.find((x) => x.id === act.dataset.msg); if (m && m.sel.length) answerAsk(m, m.sel); return; }
    if (a === 'pop-cancel') { c.pop = null; APP.render(); return; }
    if (a === 'pop-ok') { const p = c.pop; applyEdit(p.key, p.sel); return; }
    if (a === 'pop-clear') { const k = c.pop.key; applyEdit(k, k === 'filtro' ? ['todas'] : []); return; }
    const opt = t.closest('[data-opt]');
    if (opt && opt.dataset.msg) {
      const m = c.msgs.find((x) => x.id === opt.dataset.msg);
      if (!m || m.done) return;
      const v = m.q.options.find((o) => String(o.v) === opt.dataset.opt).v;
      if (m.q.multi) { m.sel = m.sel.includes(v) ? m.sel.filter((x) => x !== v) : m.sel.concat(v); APP.render(); }
      else if (!m.picking) { m.sel = [v]; m.picking = true; APP.render(); setTimeout(() => answerAsk(m, [v]), 320); }
      return;
    }
    const po = t.closest('[data-popopt]');
    if (po && c.pop) {
      const p = c.pop, slot = E.SLOT[p.key];
      let v = po.dataset.popopt; if (p.key === 'anos') v = Number(v);
      if (slot.multi) {
        if (v === 'capital') p.sel = p.sel.includes('capital') ? [] : ['capital'];
        else { p.sel = p.sel.filter((x) => x !== 'capital'); p.sel = p.sel.includes(v) ? p.sel.filter((x) => x !== v) : p.sel.concat(v); }
        APP.render();
      } else applyEdit(p.key, [v]);
      return;
    }
    const pill = t.closest('[data-edit]');
    if (pill && pill.closest('.bld')) { if (c.pop && c.pop.key === pill.dataset.edit) { c.pop = null; APP.render(); } else openPop(pill.dataset.edit, pill); return; }
    const tk = t.closest('[data-tok]');
    if (tk) {
      const k = tk.dataset.tok;
      c.tab = 'blocos'; c.view = 'bld'; c.flash = [k]; c.pop = null; c._scrollTo = k; APP.render();
      setTimeout(() => { const an = document.querySelector(`.blk[data-slot="${k}"] [data-edit]`); if (an) openPop(k, an); }, 80);
      return;
    }
    const vw = t.closest('[data-view]');
    if (vw) { c.view = vw.dataset.view; c.pop = null; APP.render(); return; }
    const tb = t.closest('[data-tab]');
    if (tb) { if (c.tab !== tb.dataset.tab) c.tabAnim = true; c.tab = tb.dataset.tab; c.pop = null; APP.render(); return; }
    const sh = t.closest('[data-sheet]');
    if (sh) { c.sheet = Number(sh.dataset.sheet); APP.render(); return; }
    if (c.pop && !t.closest('.pop')) { c.pop = null; APP.render(); }
  });

  document.addEventListener('keydown', (e) => {
    if (!onPage()) return;
    const c = C();
    if (e.target.id === 'composer' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); userSend(e.target.value); return; }
    if (e.target.dataset && e.target.dataset.other && e.key === 'Enter') {
      e.preventDefault();
      const v = e.target.value.trim(); if (v) userSend(v);
      return;
    }
    if (e.key === 'Escape' && c.pop) { c.pop = null; APP.render(); }
  });
  document.addEventListener('input', (e) => {
    if (!onPage() || e.target.id !== 'composer') return;
    const c = C(); c.draft = e.target.value;
    const b = document.querySelector('[data-act="send"]'); if (b) b.disabled = !c.draft.trim() || c.busy;
  });
  /* Passar o mouse num trecho da frase acende o bloco correspondente */
  document.addEventListener('mouseover', (e) => {
    if (!onPage()) return;
    const tk = e.target.closest && e.target.closest('[data-tok]');
    document.querySelectorAll('.blk.hl').forEach((x) => x.classList.remove('hl'));
    if (tk) { const b = document.querySelector(`.blk[data-slot="${tk.dataset.tok}"]`); if (b) b.classList.add('hl'); }
  });

  setInterval(() => {
    const el = document.querySelector('[data-think]');
    const c = APP.state.chat;
    if (!el || !c || c.thinking.length < 2) return;
    const i = (Number(el.dataset.think) + 1);
    if (i >= c.thinking.length) return;
    el.classList.add('out');
    setTimeout(() => { el.dataset.think = i; el.textContent = c.thinking[i]; el.classList.remove('out'); }, 180);
  }, 560);

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.novo = { render, before, after };
  window.NOVO = { userSend, startFrom, fresh, slug, saveDraft, resume, hasUnsaved, progressOf };
})();
