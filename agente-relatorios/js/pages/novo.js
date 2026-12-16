/* Página "Novo relatório", em duas etapas com papel claro:
   conversa (o chat ocupa a tela) e revisão ("Revisar estrutura do relatório":
   frase, bases, blocos, prévia da planilha e consulta). A conversa e os blocos editam o mesmo objeto (spec).
   Tudo o que aparece (frase, bases, prévia, consulta) é derivado dele pelo ENGINE. */
(function () {
  const E = window.ENGINE;
  const { icon, esc } = UI;
  let seq = 0;
  const nid = () => 'm' + (++seq);

  function fresh() {
    return { spec: E.empty(), msgs: [], phase: 'conversa', revTab: 'resumo', revFlash: [], revNote: null, sheet: 0, pop: null, flash: [], draft: '', busy: false, sumV: 0, askN: 0, from: null, started: false, builderOn: false, enter: false, heroAnim: true, thinking: [] };
  }
  const C = () => APP.state.chat || (APP.state.chat = fresh());
  const started = (c) => c.started || c.msgs.some((m) => m.role === 'user');
  const pendingAsk = (c) => c.msgs.find((m) => m.kind === 'ask' && !m.done);
  const TRACK = ['medida', 'foco', 'publicos', 'ufs', 'municipio', 'etapa', 'implantacao', 'anos', 'comparar', 'escolas', 'agrupar', 'abrir', 'filtro', 'cruzar', 'saida'];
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
      runAgent(ctx, c);
      if (c === APP.state.chat) APP.render();
      else if (isDraft(c) && needsSave(c)) saveDraft({ chat: c, force: true }); // o pedido (já um rascunho) foi trocado durante o turno: a resposta vai para o rascunho dele
    }, ctx.firstTurn ? 1700 : ctx.fast ? 600 : 1000);
  }

  function runAgent(ctx, c) {
    const push = (m) => c.msgs.push(Object.assign({ id: nid() }, m));
    if (ctx.notUnderstood) {
      const ex = (DATA.EXEMPLOS || []).slice(0, 3);
      push({ role: 'agent', kind: 'text', html: `<p>Não consegui ligar seu pedido às bases. Tente dizer o que medir, onde e em que ano.</p>${ex.length ? `<div class="ex-list">${ex.map((e) => `<button class="ex-btn" data-example="${esc(e.txt)}">${esc(e.txt)}</button>`).join('')}</div>` : ''}` });
      return;
    }
    (ctx.notes || []).forEach((n) => push({ role: 'agent', kind: 'note', html: esc(n) }));
    if (ctx.explain) {
      // "Outra coisa: explicar": o pedido não muda; o agente pede para a pessoa escrever e leva o foco ao campo de texto
      push({ role: 'agent', kind: 'text', html: `<p>Tudo bem. Escreva do seu jeito o que você quis dizer com “${esc(ctx.explain)}”.</p>` });
      c.focusComposer = true;
      return;
    }
    const qs = E.questions(c.spec);
    // A faixa da estrutura só aparece depois que o agente entendeu algo do primeiro pedido
    if (!c.builderOn && TRACK.some((k) => E.has(c.spec, k)) || (!c.builderOn && c.spec._amb.length)) { c.builderOn = true; c.enter = true; }
    if (ctx.firstTurn) {
      const got = E.SLOTS.filter((sl) => E.visible(c.spec, sl) && E.has(c.spec, sl.key) && !c.spec._assumed.includes(sl.key)).map((sl) => tok(sl.key, labelsOf(c.spec, sl.key)));
      if (c.spec._amb.includes('sp')) got.push(tok('ufs', 'São Paulo'));
      if (c.spec._amb.includes('detrator')) got.push(tok('medida', 'escolas detratoras em ' + E.focoNome(c.spec._ambFoco)));
      const n = qs.length;
      push({ role: 'agent', kind: 'text', html: `<p>Entendi: ${E.joinE(got)}.</p>` + (n ? `<p>Falta${n === 1 ? '' : 'm'} ${n} ${n === 1 ? 'dúvida' : 'dúvidas'}.</p>` : '') });
    } else if (ctx.source === 'chat' && (ctx.changed || []).length) {
      push({ role: 'agent', kind: 'text', html: `<p>Anotado: ${ctx.changed.filter((k) => E.SLOT[k]).map((k) => (() => { const kw = E.SLOT[k].kw, v = labelsOf(c.spec, k) || 'removido'; return v.toLowerCase().startsWith(kw.toLowerCase()) ? tok(k, v) : `${tok(k, kw)} ${esc(v)}`; })()).join('; ')}.</p>` });
    }
    if (qs.length) {
      if (!started(c) || pendingAsk(c)) return;
      c.askN += 1;
      push({ role: 'agent', kind: 'ask', q: qs[0], sel: [], done: false, idx: c.askN, total: c.askN + qs.length - 1 });
      return;
    }
    // Pedido completo: preenche os padrões e abre a revisão (o resumo vive lá, não no chat)
    E.applyDefaults(c.spec);
    if (!started(c) && ctx.source === 'blocos' && c.sumV === 0) c.started = true;
    c.sumV += 1; c.askN = 0;
    push({ role: 'agent', kind: 'text', rev: true, html: c.sumV === 1 ? '<p>Pronto. Abri a revisão para você conferir antes de gerar.</p>' : '<p>Atualizei o pedido. Abri a revisão de novo.</p>' });
    openReview(c);
  }

  /* Passa para a revisão: fecha o popover e marca a entrada para animar */
  function openReview(c) { c.phase = 'revisao'; c.pop = null; c.enter = true; c.revNote = null; }
  /* O pedido está completo e sem pergunta aberta: dá para ir para a revisão */
  const canReview = (c) => c.builderOn && !pendingAsk(c) && progressOf(c.spec).faltam === 0;

  /* ---------- Entradas do usuário ---------- */
  function userSend(text) {
    const c = C();
    text = (text || '').trim();
    if (!text || c.busy) return;
    const firstTurn = !c.builderOn;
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
      // O texto livre não vira parâmetro: o agente relê o pedido. A dúvida mostra o valor que ficou parametrizado, nunca o texto digitado.
      const got = changed.filter((k) => E.SLOT[k]).map((k) => labelsOf(res.spec, k)).filter(Boolean).join('; ');
      if (still) { pend.answer = 'Pergunta repetida abaixo'; pend.skipped = true; c.askN -= 1; } else { pend.answer = got || 'Resolvida'; pend.via = 'a partir da sua mensagem'; }
    }
    c.spec = res.spec; c.flash = changed;
    agentStep({ source: 'chat', changed: firstTurn ? [] : changed, notes: res.notes, firstTurn });
  }

  function answerAsk(msg, vals, labelTxt) {
    const c = C();
    const before = c.spec;
    c.spec = E.answer(c.spec, msg.q, vals);
    msg.done = true; msg.sel = vals; msg.justDone = true;
    msg.answer = labelTxt || msg.q.options.filter((o) => vals.map(String).includes(String(o.v))).map((o) => o.label).join(', ');
    c.flash = diffKeys(before, c.spec);
    const jarg = msg.q.amb && msg.q.amb.startsWith('jargao:');
    const note = E.noteFor(msg.q, vals, c.spec);
    agentStep({ source: 'ask', fast: true, notes: note ? [note] : [], explain: jarg && vals[0] === 'outra' ? msg.q.termo : null });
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
      const f = E.normFoco(s._ambFoco); s._amb = s._amb.filter((a) => a !== 'detrator'); delete s._ambFoco;
      s = E.setValue(s, 'medida', vals[0]);
      if (['notas', 'alternativas'].includes(s.medida)) s.foco = f;
      s.filtro = s.medida === 'nps' ? 'nps-negativo' : 'criticas';
      if (!s.agrupar) s.agrupar = 'escola';
      s = E.normalize(s);
    } else s = E.setValue(s, key, slot.multi ? vals : vals[0]);
    const changed = diffKeys(c.spec, s);
    const removed = changed.length ? removedBy(c.spec, s, key) : null;
    c.spec = s; c.flash = changed.length ? changed : [key]; c.pop = null;
    const pend = pendingAsk(c);
    if (pend && !E.questions(s).some((q) => q.id === pend.q.id)) { pend.done = true; pend.answer = labelsOf(s, pend.q.slot || (pend.q.amb === 'sp' ? 'ufs' : 'medida')); pend.via = 'nos blocos'; }
    if (c.phase === 'revisao') {
      // Na revisão a edição é direta: atualiza frase e prévia na hora, sem turno do agente nem mensagem no chat
      c.revNote = removed;
      if (c.revTab !== 'resumo') c.revFlash = c.flash.slice(); // o destaque espera a pessoa voltar ao Resumo
      APP.render();
      return;
    }
    if (changed.length) c.msgs.push({ id: nid(), role: 'sys', kind: 'text', html: `${icon('flow')}Você trocou <b>${esc(slot.kw)}</b> nos blocos: ${esc(labelsOf(s, key) || 'removido')}${removed ? '. ' + esc(removed) : ''}` });
    if (!started(c) && !E.complete(s)) { APP.render(); return; }
    if (pendingAsk(c)) { APP.render(); return; }
    agentStep({ source: 'blocos', fast: true });
  }

  /* Nota "Tirei X porque…": escolhas que o usuário tinha feito e que a regra do ENGINE.normalize tirou
     por deixarem de valer depois da troca do bloco `key`. Compara o antes e o depois (só o que tinha valor,
     não era padrão assumido e agora está vazio). */
  function removedBy(before, after, key) {
    const gone = TRACK.filter((k) => k !== key && k !== 'municipio' && E.SLOT[k] && E.has(before, k) && !E.has(after, k)
      && !(before._assumed || []).includes(k) && !(k === 'filtro' && before.filtro === 'todas'));
    if (!gone.length) return null;
    const why = key === 'medida' ? `não se aplica a ${labelsOf(after, 'medida')}`
      : key === 'agrupar' ? 'só vale com uma linha por escola'
      : 'deixou de valer com a sua mudança';
    return `Tirei ${E.joinE(gone.map((k) => E.SLOT[k].kw))} porque ${why}.`;
  }

  function confirm() {
    const c = C();
    if (!E.complete(c.spec)) return;
    E.applyDefaults(c.spec);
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
  /* Pedido em andamento que ainda não foi salvo (ou mudou desde o último salvamento) */
  const needsSave = (c) => !!(c && c.builderOn && !c.sent && sig(c) !== c.savedSig);
  /* O rascunho foi excluído em Meus relatórios: o pedido aberto deixa de apontar para ele */
  function forgetDraft(id) {
    const c = APP.state.chat;
    if (!c || c.draftId !== id) return;
    c.draftId = null; c.savedSig = sig(c);
  }

  function saveDraft(opts) {
    const c = (opts && opts.chat) || C();
    if ((c.busy && !(opts && opts.force)) || !c.builderOn || c.sent) return;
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
    c.savedSig = sig(c);
  }

  /* Abrir um rascunho de Meus relatórios: volta a conversa e os blocos como estavam */
  function resume(rep) {
    const c = fresh();
    const ch = rep.chat || {};
    c.spec = E.normalize(E.clone(rep.spec));
    c.msgs = E.clone(ch.msgs || []).filter((m) => m.kind !== 'summary'); // rascunhos antigos: o cartão de resumo não existe mais
    c.msgs.forEach((m) => { m.seen = true; m.justDone = false; });
    Object.assign(c, { sumV: ch.sumV || 0, askN: ch.askN || 0, from: ch.from || null, started: true, builderOn: true, enter: true, heroAnim: false, draftId: rep.id });
    seq = Math.max(seq, ...c.msgs.map((m) => Number(String(m.id).slice(1)) || 0));
    const p = progressOf(c.spec);
    const falta = pendingAsk(c) ? 'responda a dúvida acima para seguir' : p.faltam ? `falta${p.faltam > 1 ? 'm' : ''} ${p.faltam} ${p.faltam > 1 ? 'dúvidas' : 'dúvida'}` : 'o pedido está pronto para gerar';
    c.msgs.push({ id: nid(), role: 'sys', kind: 'text', html: `${icon('edit')}Rascunho retomado, salvo em ${UI.fmtDate(rep.editadoEm)} às ${UI.fmtTime(rep.editadoEm)}: ${falta}` });
    c.phase = canReview(c) ? 'revisao' : 'conversa'; // pedido completo e sem pergunta aberta: abre direto na revisão
    c.savedSig = sig(c);
    APP.state.chat = c;
  }

  /* Abrir um relatório existente como ponto de partida */
  function startFrom(rep) {
    const c = fresh();
    c.spec = E.normalize(E.clone(rep.spec)); c.spec._assumed = []; c.spec._amb = [];
    c.from = { id: rep.id, title: E.title(rep.spec) };
    c.started = true; c.sumV = 1; c.builderOn = true; c.enter = true; c.phase = 'revisao';
    c.msgs.push({ id: nid(), role: 'agent', kind: 'text', rev: true, html: `<p>Abri <b>${esc(c.from.title)}</b> como ponto de partida. O original continua em Meus relatórios.</p><p>Confira na revisão e mude o que precisar. Para pedir uma mudança por escrito, volte à conversa.</p>` });
    c.savedSig = sig(c); // aberto só para olhar: vira rascunho quando o pedido mudar
    APP.state.chat = c;
  }

  /* ---------- Desenho ---------- */
  function msgHTML(m, c, lastAgent) {
    if (m.kind === 'summary') return ''; // rascunhos antigos podem ter o cartão de resumo, que não existe mais
    const nw = m.seen ? '' : 'new';
    if (m.role === 'user') return `<div class="msg user ${nw}"><div class="msg-txt">${esc(m.text)}</div></div>`;
    if (m.role === 'sys') return `<div class="msg sys ${nw}"><div class="msg-txt">${m.html}</div></div>`;
    let body = '';
    if (m.kind === 'text') body = `<div class="msg-txt">${m.html}</div>`;
    if (m.kind === 'note') body = `<div class="agent-note">${icon('information')}<span>${m.html}</span></div>`;
    if (m.kind === 'ask') body = askHTML(m);
    // Voltando à conversa com o pedido completo: a última fala do agente leva de volta à revisão
    if (lastAgent && c.phase === 'conversa' && canReview(c)) body += `<div><button class="btn btn-primary btn-sm" data-act="open-review">Enviar para revisão${icon('arrow--right')}</button></div>`;
    return `<div class="msg agent ${nw} ${m.kind === 'text' ? 'is-text' : ''}"><span class="av" aria-hidden="true">${icon('ai-generate')}</span><div class="msg-body">${body}</div></div>`;
  }

  const askReady = (m) => (m.other ? !!(m.otherTxt || '').trim() : m.sel.length > 0);
  /* Marca ou desmarca "Nenhuma dessas". Várias escolhas: guarda as marcadas para devolver ao desmarcar. */
  function setOther(m, on) {
    if (!!m.other === on) return false;
    if (on) { m.selBak = m.sel; m.sel = []; } else if (m.q.multi) { m.sel = m.selBak || []; }
    m.other = on;
    return true;
  }
  function sendAsk(m) {
    if (!askReady(m)) return;
    if (m.other) { const t = m.otherTxt.trim(); m.otherTxt = ''; m.other = false; userSend(t); } else answerAsk(m, m.sel);
  }

  function askHTML(m) {
    const q = m.q;
    const hd = `<div class="ask-hd"><span class="ask-chip ${q.amb ? 'amb' : ''}">${esc(q.head)}</span><span>Dúvida ${m.idx} de ${Math.max(m.idx, m.total)}</span></div>`;
    if (m.done) {
      return `<div class="ask done ${m.justDone ? 'just-done' : ''}" data-fam="${q.fam}">${hd}<div class="ask-q">${esc(q.title)}</div>
        <div class="ask-answer">${m.skipped ? `<span class="muted">${esc(m.answer)}</span>` : `${icon('checkmark')}<b>${esc(m.answer)}</b>${m.via ? `<span class="muted">(${esc(m.via)})</span>` : ''}`}</div></div>`;
    }
    // "Nenhuma dessas" é a última opção da lista. O texto não é um valor do bloco: vai ao agente como mensagem, ele relê o pedido
    // e só o que ele conseguir parametrizar entra no relatório (se não der, a pergunta volta).
    // Escolha única: é mais um rádio, e marcar outra opção a desmarca (o texto fica guardado).
    // Várias escolhas: é exclusiva; marcada, desativa as demais, que voltam como estavam ao desmarcar.
    const opts = q.options.map((o) => Object.assign({}, o, { disabled: q.multi && m.other }));
    const other = `<div class="opt opt-other" role="${q.multi ? 'checkbox' : 'radio'}" aria-checked="${!!m.other}" tabindex="0" data-other-opt="${m.id}">
        <span class="ind ${q.multi ? '' : 'radio'}">${q.multi && m.other ? icon('checkmark') : ''}</span>
        <span class="other-body"><span class="opt-l">Nenhuma dessas</span><span class="opt-d">Explique o que precisa. Eu releio o pedido e ajusto as opções.</span>
        <input data-other="${m.id}" value="${esc(m.otherTxt || '')}" placeholder="Ex.: quero comparar com 2023" aria-label="Explique o que precisa"></span></div>`;
    const list = UI.optionsHTML(opts, m.other ? [] : m.sel, q.multi, `data-msg="${m.id}" data-opt`).replace(/<\/div>$/, other + '</div>');
    return `<div class="ask" data-fam="${q.fam}" data-msg="${m.id}">${hd}
      <div class="ask-q">${esc(q.title)}</div>${q.help ? `<div class="ask-help">${esc(q.help)}</div>` : ''}
      ${list}
      <div class="ask-ft"><button class="btn btn-primary btn-sm" data-act="ask-ok" data-msg="${m.id}" ${askReady(m) ? '' : 'disabled'}>${m.other ? `Enviar ao agente${icon('send--alt')}` : `Responder${icon('arrow--right')}`}</button></div></div>`;
  }

  /* Tela inicial: só o campo do pedido, em destaque, e exemplos. Os blocos entram depois. */
  function heroHTML(c) {
    return `<section class="hero ${c.heroAnim ? 'enter' : ''}" aria-label="Novo pedido">
      <div class="hero-in">
        <span class="hero-av" aria-hidden="true">${icon('ai-generate', 'icon-24')}</span>
        <h1>Que relatório você precisa?</h1>
        <div class="composer"><div class="composer-box"><textarea id="composer" rows="3" placeholder="Ex.: NPS dos estudantes de Mato Grosso em 2025, comparando com 2024, uma linha por regional" aria-label="Descreva o relatório">${esc(c.draft)}</textarea>
          <button class="send" data-act="send" aria-label="Enviar" ${c.draft.trim() ? '' : 'disabled'}>${icon('send--alt', 'icon-20')}</button></div>
          <p class="hero-help">Escreva do seu jeito. Eu faço perguntas para fechar o pedido e você confere antes de gerar.</p>
          <div class="composer-hint"><span>Enter envia · Shift+Enter quebra a linha</span></div></div>
      </div></section>`;
  }

  function colLetter(i) { let s = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; }
  /* Prévia só da estrutura: montada dos blocos, sem consulta ao servidor, com valores fictícios */
  function previewHTML(c) {
    const s = c.spec;
    if (!s.medida) return `<div class="empty-state">${icon('table', 'icon-24')}<h3>A prévia aparece quando o pedido tiver o que medir</h3><p>Ela mostra as colunas e as abas da planilha que você vai receber.</p></div>`;
    const col = E.columns(s);
    const i = Math.min(c.sheet, col.sheets.length - 1);
    const sh = col.sheets[i];
    const grain = s.agrupar ? `Uma linha por ${E.pills(s, 'agrupar')[0].label.toLowerCase()}` : 'Uma linha por escola, regional ou estado: a definir';
    let body = '';
    const table = (head, trs) => `<table class="sheet"><thead><tr><th></th>${head.map((_, k) => `<th>${colLetter(k)}</th>`).join('')}</tr></thead><tbody>${trs}</tbody></table>`;
    if (sh.meta) {
      // Mesmo conteúdo da aba que vai no arquivo (ENGINE.about)
      let n = 0;
      const rows = E.aboutRows(E.about(s, { versao: 1, linhas: col.rows }));
      body = table(['', ''], rows.map((x) => (x.sec ? `<tr class="sec-r"><td class="rn">${++n}</td><td colspan="2">${esc(x.sec)}</td></tr>`
        : `<tr><td class="rn">${++n}</td><td class="meta-k">${esc(x[0])}</td><td class="meta-v">${esc(x[1])}</td></tr>`)).join(''));
    } else if (sh.origem || sh.calculo) {
      // Aba do relatório auditável. SIMULAÇÃO FICTÍCIA: depende do time técnico. Na prévia, o Cálculo mostra o texto das fórmulas.
      const au = E.audit(s, 'prev');
      const d = sh.origem ? au.origem : au.calculo;
      const show = d.rows.slice(0, sh.origem ? 8 : 6);
      const rest = d.rows.length - show.length;
      body = table(sh.cols, `<tr class="colh"><td class="rn">1</td>${sh.cols.map((h) => `<td>${esc(h)}</td>`).join('')}</tr>
        ${show.map((r, k) => `<tr><td class="rn">${k + 2}</td>${r.map((v) => (v && typeof v === 'object' ? `<td class="fx" title="${esc(v.a1)}">${esc(v.a1)}</td>` : `<td class="${typeof v === 'number' ? 'num' : ''}">${esc(v)}</td>`)).join('')}</tr>`).join('')}
        ${rest > 0 ? `<tr class="more"><td class="rn">…</td><td colspan="${sh.cols.length}">mais ${E.nf0.format(rest)} linhas${sh.origem ? ' de exemplo' : ''}</td></tr>` : ''}`);
    } else {
      const sample = E.sampleRows(s, sh, 3, 'prev');
      const rest = col.rows - sample.length;
      body = `<table class="sheet"><thead><tr><th></th>${sh.cols.map((_, k) => `<th>${colLetter(k)}</th>`).join('')}</tr></thead><tbody>
        <tr class="colh"><td class="rn">1</td>${sh.cols.map((h) => `<td>${esc(h)}</td>`).join('')}</tr>
        ${sample.map((r, k) => `<tr><td class="rn">${k + 2}</td>${r.map((v) => `<td class="${/^[−+\-\d▲▼●]/.test(v) && !/^Escola/.test(v) ? 'num' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}
        ${rest > 0 ? `<tr class="more"><td class="rn">…</td><td colspan="${sh.cols.length}">mais ${E.nf0.format(rest)} linhas</td></tr>` : ''}</tbody></table>`;
    }
    return `<div class="prev-flag">${icon('information')}Exemplo, não são dados reais</div>
      <div class="sheet-info"><span><b>${esc(grain)}</b></span><span>cerca de <b>${E.nf0.format(col.rows)}</b> ${col.rows === 1 ? 'linha' : 'linhas'}</span><span><b>${col.sheets[0].cols.length}</b> colunas na primeira aba</span><span><b>${col.sheets.length}</b> ${col.sheets.length > 1 ? 'abas' : 'aba'}</span><span>${icon('document')} ${esc(slug(E.title(s)))}.xls</span></div>
      <div class="sheet-wrap"><div class="sheet-scroll">${body}</div>
      <div class="sheet-tabs" role="tablist">${col.sheets.map((x, k) => `<button data-sheet="${k}" aria-pressed="${k === i}">${esc(x.name)}</button>`).join('')}</div></div>
      <p class="muted" style="font-size:var(--fs-xs);margin-top:8px">A aba “Sobre o relatório” leva junto com o arquivo o pedido, os filtros, as bases com data, o cálculo e o que entrou ou ficou de fora. As abas “Dados de origem” e “Cálculo” trazem as fórmulas.</p>`;
  }
  const slug = (t) => E.norm(t).trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function sqlHTML(c) {
    return UI.sqlHTML(c.spec, 'Consulta ilustrativa gerada a partir dos blocos. Serve para o time de dados auditar o pedido; quem pede não precisa ler. Tabelas com os nomes do lake da PADI.');
  }

  function popOpts(s, key) {
    const opts = E.optsOf(s, key);
    if (key === 'ufs') return [{ v: 'capital', label: 'Só o município de São Paulo', desc: 'Capital, ' + E.nf0.format(DATA.ESCOLAS_CAPITAL_SP) + ' escolas' }].concat(opts);
    return opts;
  }

  /* "No nível": seleção em cascata (eixo, componente, item, pergunta). p.nav guarda o caminho aberto. */
  function focoPopBody(c) {
    const p = c.pop, s = c.spec, nav = p.nav || [];
    const lv = E.focoNivel(s, nav), cur = s.foco ? E.focoKey(E.normFoco(s.foco)) : '';
    const head = nav.length
      ? `<div class="pop-nav"><button class="pop-back" data-act="pop-up" aria-label="Voltar um nível">${icon('arrow--left')}${esc(nav[nav.length - 1])}</button></div><div class="pop-trail">${esc(['No nível'].concat(nav).join(' › '))}</div>`
      : `<div class="pop-hd">${esc(E.SLOT.foco.q(s))}</div><div class="pop-help">Escolha até onde descer: eixo, componente, item ou pergunta.</div>`;
    const list = lv.entries.map((e, i) => (e.kind === 'go'
      ? `<button class="opt drill" data-fidx="${i}" aria-label="${esc(e.label)}: abrir"><span><span class="opt-l">${esc(e.label)}</span><span class="opt-d">${esc(e.desc)}</span></span>${icon('chevron--right')}</button>`
      : `<button class="opt" data-fidx="${i}" role="radio" aria-checked="${E.focoKey(e.foco) === cur}"><span class="ind radio"></span><span><span class="opt-l">${esc(e.label)}</span>${e.desc ? `<span class="opt-d">${esc(e.desc)}</span>` : ''}</span></button>`)).join('');
    return head + `<div class="ask-opts" role="radiogroup">${list}</div>`;
  }

  function popHTML(c) {
    const p = c.pop; if (!p) return '';
    const s = c.spec, slot = E.SLOT[p.key];
    if (p.key === 'foco') {
      const pos = `${p.up ? 'bottom:' + p.bottom + 'px' : 'top:' + p.top + 'px'};--pop-mh:${p.maxH}px`;
      const enter = !p.shown; p.shown = true;
      return `<div class="pop ${enter ? 'enter' : ''} ${p.up ? 'up' : ''}" data-fam="${slot.fam}" style="left:${p.x}px;${pos}" role="dialog" aria-label="${esc(slot.kw)}">${focoPopBody(c)}
        <div class="pop-ft"><span class="spacer"></span><button class="btn btn-secondary btn-sm" data-act="pop-cancel">Cancelar</button></div></div>`;
    }
    const opts = popOpts(s, p.key);
    const multi = !!slot.multi && !(p.key === 'ufs' && p.sel.includes('capital'));
    const pos = `${p.up ? 'bottom:' + p.bottom + 'px' : 'top:' + p.top + 'px'};--pop-mh:${p.maxH}px`;
    const canClear = !slot.req && E.has(s, p.key) && !(p.key === 'filtro' && s.filtro === 'todas');
    const enter = !p.shown; p.shown = true;
    return `<div class="pop ${enter ? 'enter' : ''} ${p.up ? 'up' : ''}" data-fam="${slot.fam}" style="left:${p.x}px;${pos}" role="dialog" aria-label="${esc(slot.kw)}">
      <div class="pop-hd">${esc(typeof slot.q === 'function' ? slot.q(s) : slot.q)}</div>${slot.help ? `<div class="pop-help">${esc(slot.help)}</div>` : ''}
      ${UI.optionsHTML(opts, p.sel, multi || (slot.multi && p.key === 'ufs'), 'data-popopt')}
      <div class="pop-ft">${canClear ? '<button class="btn btn-ghost btn-sm" data-act="pop-clear">Remover</button>' : ''}<span class="spacer"></span>
        <button class="btn btn-secondary btn-sm" data-act="pop-cancel">Cancelar</button>${slot.multi ? '<button class="btn btn-primary btn-sm" data-act="pop-ok">Aplicar</button>' : ''}</div></div>`;
  }

  /* Blocos que faltam para o pedido ficar completo (nomes dos blocos, na ordem da tela) */
  function missingKw(s) {
    const out = E.SLOTS.filter((sl) => sl.req && E.visible(s, sl) && sl.def === undefined && !E.has(s, sl.key)).map((sl) => sl.kw);
    if ((s._amb || []).includes('sp') && !out.includes(E.SLOT.ufs.kw)) out.push(E.SLOT.ufs.kw);
    if ((s._amb || []).includes('detrator') && !out.includes(E.SLOT.medida.kw)) out.push(E.SLOT.medida.kw);
    return out;
  }

  /* Etapa 1: o chat ocupa a tela */
  function conversaHTML(c) {
    let lastAgent = -1;
    c.msgs.forEach((m, k) => { if (m.role === 'agent' && m.kind !== 'summary') lastAgent = k; });
    return `<div class="workspace" id="workspace">
      <section class="card chat" aria-label="Conversa com o agente">
        <div class="panel-hd"><span class="ttl">${icon('chat')}Conversa</span>${c.from ? `<span class="muted" style="font-size:var(--fs-sm)">a partir de ${esc(c.from.title)}</span>` : ''}${c.builderOn ? `<span class="spacer"></span>${draftBtnHTML()}` : ''}</div>
        <div class="chat-log" id="chat-log">${c.msgs.map((m, k) => msgHTML(m, c, k === lastAgent && !c.busy)).join('')}
          ${c.busy ? `<div class="msg agent thinking-row"><span class="av live">${icon('ai-generate')}</span><div class="msg-body"><span class="thinking" role="status"><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span><span class="shimmer" data-think="0">${esc(c.thinking[0] || 'Pensando')}</span></span></div></div>` : ''}</div>
        ${pendingAsk(c) && !c.busy ? '' : `        <div class="composer"><div class="composer-box"><textarea id="composer" rows="2" placeholder="${started(c) ? 'Responda, ou diga o que mudar. Ex.: inclui a equipe gestora' : 'Ex.: NPS dos estudantes de Mato Grosso em 2025, comparando com 2024, uma linha por regional'}" aria-label="Mensagem para o agente">${esc(c.draft)}</textarea>
          <button class="send" data-act="send" aria-label="Enviar" ${c.draft.trim() && !c.busy ? '' : 'disabled'}>${icon('send--alt', 'icon-20')}</button></div>
          <div class="composer-hint"><span>Enter envia · Shift+Enter quebra a linha</span></div></div>`}
      </section>${popHTML(c)}</div>`;
  }

  /* Etapa 2: "Revisar estrutura do relatório". Cabeçalho fixo com título, subtítulo e as icon tabs à direita; embaixo, só o conteúdo da aba ativa. */
  const REV_TABS = [['resumo', 'Resumo', 'document'], ['blocos', 'Blocos', 'flow'], ['previa', 'Prévia da planilha', 'table'], ['consulta', 'Consulta', 'sql']];
  function revisaoHTML(c) {
    const s = E.applyDefaults(E.clone(c.spec)); // o que o pedido assume sem dizer aparece já preenchido
    const miss = missingKw(s);
    const ready = progressOf(s).faltam === 0;
    const assumed = (s._assumed || []).filter((k) => E.SLOT[k] && E.visible(s, E.SLOT[k]) && E.has(s, k));
    const tab = REV_TABS.some((x) => x[0] === c.revTab) ? c.revTab : 'resumo';
    let body = '';
    if (tab === 'resumo') {
      body = `${UI.sentenceHTML(s, { flash: c.flash })}
        ${c.revNote ? `<div class="rev-note" role="status">${icon('information')}<span>${esc(c.revNote)}</span></div>` : ''}
        ${assumed.length ? `<p class="rev-assumed">Como você não disse, assumi ${E.joinE(assumed.map((k) => tok(k, labelsOf(s, k))))}. Dá para trocar nos blocos.</p>` : ''}
        ${UI.badgesHTML(s)}${UI.checksHTML(s)}`;
    } else if (tab === 'blocos') body = UI.blocksHTML(c.spec, { flash: c.flash });
    else if (tab === 'previa') body = previewHTML({ spec: s, sheet: c.sheet });
    else body = sqlHTML({ spec: s });
    return `<div class="workspace review" id="workspace">
      <section class="card rev ${c.enter ? 'enter' : ''}" aria-label="Revisão do pedido">
        <div class="rev-hd">
          <div class="rev-hd-row"><div class="rev-hd-t"><h1>Revisar estrutura do relatório</h1><p>Ajuste aqui se algo não ficou como você pediu.${c.from ? ` Partiu de <b>${esc(c.from.title)}</b>.` : ''}</p></div>
          <div class="icon-tabs" role="tablist" aria-label="Partes da revisão">${REV_TABS.map(([id, nome, ic]) =>
            `<button role="tab" id="revtab-${id}" data-revtab="${id}" aria-selected="${tab === id}" aria-controls="revpanel" tabindex="${tab === id ? 0 : -1}">${icon(ic, 'icon-20')}<span>${nome}</span>${id === 'blocos' && miss.length ? `<span class="rev-dot" title="${miss.length > 1 ? `Faltam ${miss.length} blocos` : 'Falta 1 bloco'}" aria-label="${miss.length > 1 ? `faltam ${miss.length} blocos` : 'falta 1 bloco'}">${miss.length}</span>` : ''}</button>`).join('')}</div></div>
        </div>
        <div class="rev-body" id="rev-body"><section class="rev-sec rev-pane" id="revpanel" role="tabpanel" aria-labelledby="revtab-${tab}">${body}</section></div>
        <div class="rev-ft"><span class="rev-save">${draftBtnHTML()}</span><span class="spacer"></span>
          ${ready ? '' : `<button class="rev-hint" data-act="goto-blocos" role="status">${icon('warning--alt')}Complete o bloco “${esc(miss[0] || 'pendente')}”${miss.length > 1 ? ` (faltam ${miss.length})` : ''}</button>`}
          <span class="bld-actions"><button class="btn btn-secondary" data-act="back">${icon('arrow--left')}Voltar à conversa</button>
          <button class="btn btn-primary" data-act="confirm" ${ready ? '' : 'disabled'} ${ready ? '' : `title="Complete o bloco ${esc(miss[0] || 'pendente')}"`}>Confirmar e gerar${icon('arrow--right')}</button></span></div>
      </section>${popHTML(c)}</div>`;
  }

  /* Salvar como rascunho: guarda o pedido inacabado (conversa e blocos) e leva para Meus relatórios.
     Não há salvamento automático: o rascunho só existe quando a pessoa pede. Reabrir um rascunho
     e criar de novo atualiza o mesmo card. */
  const draftBtnHTML = () => `<button class="btn btn-ghost btn-sm" data-act="save-draft">${icon('edit')}Salvar como rascunho</button>`;
  function createDraft(c) {
    if (c.busy) return;
    saveDraft({ force: true });
    if (c.draftId) APP.draftCreated(c.draftId);
  }
  function setRevTab(c, id, focus) {
    c.revTab = id; c.pop = null; c.focusTab = !!focus;
    if (id === 'resumo' && c.revFlash.length) { c.flash = c.revFlash; c.revFlash = []; }
    APP.render();
  }

  function render() {
    const c = C();
    if (!c.msgs.length && !c.busy) return heroHTML(c);
    return c.phase === 'revisao' ? revisaoHTML(c) : conversaHTML(c);
  }

  /* Depois de desenhar: rolagem do chat, foco e fim do destaque dos blocos.
     Cada área que rola (chat, blocos da faixa, revisão) guarda a posição para não pular a cada desenho. */
  let lastLen = -1, lastBusy = false, lastPhase = null, keepFocus = false, revScroll = 0, chatScroll = 0, popScroll = 0;
  function before() {
    const a = document.activeElement;
    keepFocus = a && a.id === 'composer';
    const r = document.getElementById('rev-body'); if (r) revScroll = r.scrollTop;
    const l = document.getElementById('chat-log'); if (l) chatScroll = l.scrollTop;
    const po = document.querySelector('.pop .ask-opts'); popScroll = po ? po.scrollTop : 0;
  }
  function after() {
    const c = C();
    const log = document.getElementById('chat-log');
    const phaseChanged = c.phase !== lastPhase;
    const grew = c.msgs.length !== lastLen || c.busy !== lastBusy || phaseChanged;
    if (log) {
      log.scrollTop = grew ? log.scrollHeight : chatScroll;
      // Mensagem nova mais alta que a área do chat (uma pergunta com muitas opções): mostra o começo dela, onde está a pergunta
      const last = grew && !c.busy && log.querySelector('.msg:last-child');
      if (last && last.offsetHeight > log.clientHeight - 24) log.scrollTop += last.getBoundingClientRect().top - log.getBoundingClientRect().top - 12;
    }
    lastLen = c.msgs.length; lastBusy = c.busy; lastPhase = c.phase;
    const rev = document.getElementById('rev-body'); if (rev) rev.scrollTop = phaseChanged ? 0 : revScroll;
    const po = document.querySelector('.pop .ask-opts'); if (po) po.scrollTop = c.pop && c.pop.reset ? 0 : popScroll;
    if (c.pop) { c.pop.at = Date.now(); c.pop.reset = false; }
    if (c.focusTab) { c.focusTab = false; const tb = document.querySelector('[data-revtab][aria-selected="true"]'); if (tb) tb.focus(); }
    if (c.focusComposer && !c.busy) { c.focusComposer = false; const tb = document.getElementById('composer'); if (tb) { tb.focus(); tb.setSelectionRange(tb.value.length, tb.value.length); } } // a rolagem restaurada acima não deve fechar o popover
    if (keepFocus) { const t = document.getElementById('composer'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
    if (c.focusOther) { const t = document.querySelector(`input[data-other="${c.focusOther}"]`); c.focusOther = null; if (t) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); } }
    if (c.flash.length) setTimeout(() => { c.flash = []; }, 0);
    if (c.enter) setTimeout(() => { c.enter = false; }, 0);
    if (!c.msgs.length) { const t = document.getElementById('composer'); if (t) t.focus(); }
    animateNew(c);
    c.heroAnim = false;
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
          if (n.classList.contains('ex-list')) { n.classList.add('w'); n.style.setProperty('--d', (t + 60) + 'ms'); t += 160; } else if (n.classList.contains('tok') || n.tagName === 'B') { n.classList.add('w'); n.style.setProperty('--d', t + 'ms'); t += 70; } else walk(n);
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
      const items = el.querySelectorAll('.opt, .ask-ft');
      items.forEach((o, i) => o.style.setProperty('--d', (t + 220 + i * 55) + 'ms'));
      t += 260 + items.length * 55;
    });
    c.msgs.forEach((m) => { m.seen = true; });
  }

  /* ---------- Eventos ---------- */
  const onPage = () => APP.state.page === 'novo';
  const POP_MAX = 360;
  function openPop(key, anchor) {
    const c = C();
    const r = anchor.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight, gap = 6, margin = 8;
    const w = Math.min(340, vw - 2 * margin);
    const x = Math.max(margin, Math.min(r.left, vw - w - margin));
    const s = c.spec;
    // altura natural estimada: cabeçalho e rodapé (~130px) mais ~52px por opção, no máximo 360px
    const natural = Math.min(POP_MAX, 130 + (key === 'foco' ? E.focoNivel(s, []).entries.length : popOpts(s, key).length) * 52);
    const below = vh - r.bottom - gap - margin, above = r.top - gap - margin;
    const up = below < natural && above > below;
    const maxH = Math.max(160, Math.min(POP_MAX, up ? above : below));
    let sel = Array.isArray(s[key]) ? s[key].slice() : (s[key] != null ? [s[key]] : []);
    if (key === 'ufs' && s.municipio) sel = ['capital'];
    c.pop = { key, nav: [], x, up, top: Math.round(r.bottom + gap), bottom: Math.round(vh - r.top + gap), maxH: Math.floor(maxH), sel, at: Date.now() };
    APP.render();
  }
  function closePop() {
    const c = C();
    if (c && c.pop) { c.pop = null; APP.render(); }
  }
  // rolar a página ou a área dos blocos, ou redimensionar a janela, fecha o popover
  document.addEventListener('scroll', (e) => {
    const c = C();
    if (!c || !c.pop || !onPage()) return;
    if (e.target.closest && e.target.closest('.pop')) return;
    if (Date.now() - c.pop.at < 150) return; // rolagens causadas pelo próprio redesenho ou pelo posicionamento ao abrir pelo resumo
    closePop();
  }, true);
  window.addEventListener('resize', () => { if (onPage()) closePop(); });

  document.addEventListener('click', (e) => {
    if (!onPage()) return;
    const c = C();
    const t = e.target;
    const act = t.closest('[data-act]');
    const a = act && act.dataset.act;
    if (a === 'send') { userSend(document.getElementById('composer').value); return; }
    if (a === 'confirm') { confirm(); return; }
    if (a === 'save-draft') { createDraft(c); return; }
    if (a === 'goto-blocos') { setRevTab(c, 'blocos'); return; }
    const rt = t.closest('[data-revtab]');
    if (rt) { setRevTab(c, rt.dataset.revtab, true); return; }
    if (a === 'open-review') { if (canReview(c)) { openReview(c); APP.render(); } return; }
    if (a === 'back') {
      c.phase = 'conversa'; c.pop = null; c.revNote = null;
      // Se uma edição na revisão deixou o pedido incompleto, o agente já pergunta o que falta
      if (!canReview(c) && !pendingAsk(c)) agentStep({ source: 'blocos', fast: true }); else APP.render();
      return;
    }
    if (a === 'ask-ok') { const m = c.msgs.find((x) => x.id === act.dataset.msg); if (m) sendAsk(m); return; }
    if (a === 'pop-up') { c.pop.nav.pop(); c.pop.reset = true; APP.render(); return; }
    if (a === 'pop-cancel') { c.pop = null; APP.render(); return; }
    if (a === 'pop-ok') { const p = c.pop; applyEdit(p.key, p.sel); return; }
    if (a === 'pop-clear') { const k = c.pop.key; applyEdit(k, k === 'filtro' ? ['todas'] : []); return; }
    const opt = t.closest('[data-opt]');
    if (opt && opt.dataset.msg) {
      const m = c.msgs.find((x) => x.id === opt.dataset.msg);
      if (!m || m.done) return;
      const v = m.q.options.find((o) => String(o.v) === opt.dataset.opt).v;
      if (m.q.multi) { if (m.other) return; m.sel = m.sel.includes(v) ? m.sel.filter((x) => x !== v) : m.sel.concat(v); APP.render(); }
      else { m.other = false; m.sel = [v]; APP.render(); } // escolha única só marca: a resposta vai pelo botão Responder, e dá para trocar antes
      return;
    }
    const oo = t.closest('[data-other-opt]');
    if (oo) {
      const m = c.msgs.find((x) => x.id === oo.dataset.otherOpt);
      if (!m || m.done) return;
      const inInput = !!t.closest('input');
      // Clicar no campo sempre marca; clicar na linha alterna nas várias escolhas e marca na escolha única
      const on = inInput || !m.q.multi ? true : !m.other;
      if (setOther(m, on)) { if (on) c.focusOther = m.id; APP.render(); }
      else if (on && !inInput) { const inp = oo.querySelector('input'); if (inp) inp.focus(); }
      return;
    }
    const fi = t.closest('[data-fidx]');
    if (fi && c.pop && c.pop.key === 'foco') {
      const en = E.focoNivel(c.spec, c.pop.nav).entries[Number(fi.dataset.fidx)];
      if (!en) return;
      if (en.kind === 'go') { c.pop.nav.push(en.name); c.pop.reset = true; APP.render(); } else applyEdit('foco', [en.foco]);
      return;
    }
    const ex = t.closest('[data-example]');
    if (ex) { userSend(ex.dataset.example); return; }
    const po = t.closest('[data-popopt]');
    if (po && c.pop) {
      const p = c.pop, slot = E.SLOT[p.key];
      let v = po.dataset.popopt; if (p.key === 'anos' || (p.key === 'implantacao' && /^\d{4}$/.test(v))) v = Number(v);
      if (slot.multi) {
        if (p.key === 'implantacao') {
          // "Todas", "só em implantação" e "sem elas" valem sozinhas; anos se combinam entre si
          if (typeof v === 'string') p.sel = p.sel.includes(v) ? [] : [v];
          else { p.sel = p.sel.filter((x) => typeof x === 'number'); p.sel = p.sel.includes(v) ? p.sel.filter((x) => x !== v) : p.sel.concat(v); }
        } else if (v === 'capital') p.sel = p.sel.includes('capital') ? [] : ['capital'];
        else { p.sel = p.sel.filter((x) => x !== 'capital'); p.sel = p.sel.includes(v) ? p.sel.filter((x) => x !== v) : p.sel.concat(v); }
        APP.render();
      } else applyEdit(p.key, [v]);
      return;
    }
    const pill = t.closest('[data-edit]');
    if (pill && pill.closest('.blk-list')) { if (c.pop && c.pop.key === pill.dataset.edit) { c.pop = null; APP.render(); } else openPop(pill.dataset.edit, pill); return; }
    const tk = t.closest('[data-tok]');
    if (tk) {
      const k = tk.dataset.tok;
      const nth = [...document.querySelectorAll(`.tok[data-tok="${k}"]`)].indexOf(tk);
      c.flash = [k]; c.pop = null;
      APP.render();
      // O popover abre ali mesmo, junto do trecho clicado (na conversa ou na revisão)
      setTimeout(() => { const an = document.querySelectorAll(`.tok[data-tok="${k}"]`)[Math.max(nth, 0)]; if (an) openPop(k, an); }, 80);
      return;
    }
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
      const m = c.msgs.find((x) => x.id === e.target.dataset.other); if (m) sendAsk(m);
      return;
    }
    if (e.target.dataset && e.target.dataset.otherOpt && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); e.target.click(); return; }
    if (e.key === 'Escape' && c.pop) { c.pop = null; APP.render(); return; }
    const rt = e.target.closest && e.target.closest('[data-revtab]');
    if (rt && c.phase === 'revisao' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const i = REV_TABS.findIndex((x) => x[0] === rt.dataset.revtab), n = REV_TABS.length;
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n;
      setRevTab(c, REV_TABS[j][0], true);
    }
  });
  document.addEventListener('input', (e) => {
    if (onPage() && e.target.dataset && e.target.dataset.other) {
      const m = C().msgs.find((x) => x.id === e.target.dataset.other); if (!m || m.done) return;
      m.otherTxt = e.target.value;
      if (setOther(m, true)) { C().focusOther = m.id; APP.render(); return; } // escrever já marca "Nenhuma dessas"
      const b = document.querySelector(`[data-act="ask-ok"][data-msg="${m.id}"]`); if (b) b.disabled = !askReady(m);
      return;
    }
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
  window.NOVO = { userSend, startFrom, fresh, slug, saveDraft, forgetDraft, resume, progressOf };
})();
