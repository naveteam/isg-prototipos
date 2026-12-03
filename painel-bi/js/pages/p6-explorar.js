/* P6 Explorar perguntas: "Por que esta nota?" (mudança M13).
   As 8 tabelas dos eixos (detalhamento e alternativas, 2 por eixo) viram uma página. */
(function () {
  const { icon, f1, f0, info, note, tag, legendItem, stack, esc } = UI;
  const LIKERT = ['#12805C', '#6CC3A0', '#C9C5D3', '#E8912A', '#C8381A'];
  const LIKERT_FG = ['#fff', '#0B3D2B', '#1E1A26', '#3D2000', '#fff'];

  window.PAGES_ENTER = window.PAGES_ENTER || {};
  window.PAGES_ENTER.explorar = function (state, params) {
    if (params.comp) {
      const e = DATA.EIXOS.find((x) => x.componentes.includes(params.comp));
      if (e) state.ui.eixo = e.id;
      state.ui.comp = params.comp;
      state.ui.tema = params.tema || null;
      state.ui.pergunta = params.q || null;
      state.ui.expanded = params.q ? [params.q] : [];
    }
  };

  function arvore(state) {
    return `<section class="card">
      <div class="card-hd"><h2 class="ttl">Onde estou</h2>${info('arvore')}</div>
      <nav class="tree" aria-label="Eixo, componente e tema">
        ${DATA.EIXOS.map((e) => {
          const openE = e.id === state.ui.eixo;
          return `<button class="tree-i lv1 ${openE ? 'open' : ''}" data-set="eixo" data-val="${e.id}" data-reset="tema,pergunta,expanded" aria-expanded="${openE}">${icon('chevron--down', 'chev')}${esc(e.nome)}</button>
          ${openE ? e.componentes.map((c) => {
            const openC = c === state.ui.comp;
            return `<button class="tree-i lv2 ${openC ? 'open' : ''}" data-set="comp" data-val="${esc(c)}" data-reset="tema,pergunta,expanded" aria-expanded="${openC}">${icon('chevron--down', 'chev')}${esc(c)}</button>
            ${openC ? `<button class="tree-i lv3 ${!state.ui.tema ? 'sel' : ''}" data-set="tema" data-val="" data-reset="pergunta">Todos os temas</button>`
              + DATA.detalhe(state.f, c).temas.map((t) => `<button class="tree-i lv3 ${state.ui.tema === t.nome ? 'sel' : ''}" data-set="tema" data-val="${esc(t.nome)}" data-reset="pergunta">${esc(t.nome)}</button>`).join('') : ''}`;
          }).join('') : ''}`;
        }).join('')}
      </nav>
    </section>`;
  }

  /* Público respondente: faixa de filtro logo acima da tabela que ele filtra */
  function publicos(state) {
    const sel = state.ui.publicos;
    const box = (on) => `<span class="cbx" aria-hidden="true">${on ? icon('checkmark') : ''}</span>`;
    // "Todos" marcado quando nenhum público está escolhido (no Power BI: "Selecionar tudo" da segmentação)
    return `<div class="pub-bar" role="group" aria-label="Público respondente">
      <span class="pub-lbl">Público respondente${info('publico')}</span>
      <button class="opt-multi check" data-set="pubTodos" data-val="1" data-reset="publicos" aria-pressed="${!sel.length}">${box(!sel.length)}Todos</button>
      ${DATA.PUBLICOS.map((p) => `<button class="opt-multi check" data-toggle="publicos" data-val="${esc(p)}" aria-pressed="${sel.includes(p)}">${box(sel.includes(p))}${esc(p)}</button>`).join('')}
    </div>`;
  }

  function qRow(state, q, det, selId) {
    const stat = state.ui.stat;
    const open = state.ui.expanded.includes(q.id);
    const sel = selId === q.id;
    let dist, media, n;
    if (!q.alvo.length) {
      dist = '<span class="muted">Não perguntado aos públicos marcados</span>'; media = '<span class="muted">·</span>'; n = '<span class="muted">·</span>';
    } else if (q.oculto) {
      dist = `<span class="status low">${icon('warning--alt')}N abaixo do mínimo: resultado oculto</span>`; media = '<span class="muted">·</span>'; n = `<span class="status low">&lt;${DATA.N_MIN}</span>`;
    } else {
      if (stat === 'pct') dist = stack(q.dist, LIKERT, { fg: LIKERT_FG, labels: det.alts, aria: 'Distribuição das respostas' });
      else if (stat === 'media') dist = `<span class="databar wide"><i style="width:${q.nota * 10}%"></i></span>`;
      else dist = `<span class="databar wide n"><i style="width:${Math.min(100, Math.sqrt(q.n) / Math.sqrt(q.maxN) * 100)}%"></i></span>`;
      media = `<b class="num">${f1(q.nota)}</b>`; n = `<span class="num">${f0(q.n)}</span>`;
    }
    const alts = open && q.alvo.length && !q.oculto ? det.alts.map((a, i) => {
      const cnt = Math.round(q.n * q.dist[i] / 100);
      const bar = stat === 'n' ? Math.sqrt(cnt) / Math.sqrt(q.n) * 100 : q.dist[i];
      return `<tr class="alt"><td class="c-q">${esc(a)}</td>
        <td class="c-dist"><span class="altbar"><i style="width:${bar}%;background:${LIKERT[i]}"></i><em>${stat === 'n' ? f0(cnt) : q.dist[i] + '%'}</em></span></td>
        <td class="c-m num muted">${[10, 7.5, 5, 2.5, 0][q.polaridade === 'direta' ? i : 4 - i].toString().replace('.', ',')} pts</td><td class="c-n num">${f0(cnt)}</td></tr>`;
    }).join('') : '';
    return `<tr class="q ${sel ? 'sel' : ''}" data-set="pergunta" data-val="${q.id}">
        <td class="c-q"><div class="qcell"><button class="exp" data-toggle="expanded" data-val="${q.id}" aria-expanded="${open}" aria-label="${open ? 'Recolher' : 'Abrir'} alternativas">${icon(open ? 'chevron--down' : 'chevron--right')}</button>
          <span>${esc(q.texto)}<small class="qmeta">${q.id} · ${esc(q.tema)}</small></span></div></td>
        <td class="c-dist">${dist}</td><td class="c-m">${media}</td><td class="c-n">${n}</td></tr>${alts}`;
  }

  /* Pergunta mostrada em "Sobre esta pergunta": a escolhida ou, sem escolha, a de menor nota do tema visível */
  function perguntaAtual(state, det) {
    const temas = state.ui.tema ? det.temas.filter((t) => t.nome === state.ui.tema) : det.temas;
    const all = temas.flatMap((t) => t.perguntas.map((p) => ({ ...p, tema: t.nome })));
    return all.find((x) => x.id === state.ui.pergunta) || all.slice().sort((a, b) => a.nota - b.nota)[0];
  }

  function tabela(state, det) {
    const temas = state.ui.tema ? det.temas.filter((t) => t.nome === state.ui.tema) : det.temas;
    const qs = temas.flatMap((t) => t.perguntas.map((p) => ({ ...p, tema: t.nome })));
    const maxN = Math.max(1, ...qs.map((q) => q.n));
    const selId = perguntaAtual(state, det).id;
    qs.forEach((q) => { q.maxN = maxN; });
    const stats = [['pct', '% por alternativa'], ['media', 'Média pontuada'], ['n', 'N de respondentes']];
    const colHead = { pct: 'Distribuição das respostas', media: 'Média pontuada (0 a 10)', n: 'Respondentes' }[state.ui.stat];
    return `<section class="card has-note">${note('M13')}
      <div class="card-hd"><h2 class="ttl crumb">${esc(det.eixo.nome)} ${icon('chevron--down', 'crumb-sep')} ${esc(det.comp)} ${icon('chevron--down', 'crumb-sep')} ${esc(state.ui.tema || 'Todos os temas')}</h2>${info('ver-por')}</div>
      ${publicos(state)}
      <div class="line-tabs" role="group" aria-label="Ver por">
        ${stats.map(([k, l]) => `<button data-set="stat" data-val="${k}" aria-pressed="${state.ui.stat === k}">${l}</button>`).join('')}
      </div>
      <div class="table-wrap">
        <table class="matrix qtable">
          <thead><tr><th class="c-q">Pergunta e alternativas</th><th class="c-dist">${colHead}</th><th class="c-m">Média</th><th class="c-n">N</th></tr></thead>
          <tbody>${qs.map((q) => qRow(state, q, det, selId)).join('')}</tbody>
        </table>
      </div>
      <p class="reading">Alternativas na ordem da escala, não em ordem alfabética. Clique na seta para abrir as alternativas e na linha para ver os detalhes da pergunta.</p>
      <div class="legend-row">
        <div class="legend">${state.ui.stat === 'pct' ? det.alts.map((a, i) => legendItem(LIKERT[i], i === 2 ? 'Neutro' : a)).join('') : legendItem('var(--data)', state.ui.stat === 'media' ? 'Média pontuada' : 'Respondentes (escala em raiz)')}</div>
      </div>
    </section>`;
  }

  function sobre(state, det) {
    const q = perguntaAtual(state, det);
    const campo = (titulo, txt, key) => `<div class="about-f"><h3>${titulo}${key ? info(key) : ''}</h3><p>${txt}</p></div>`;
    return `<section class="card">
      <div class="card-hd"><h2 class="ttl">Sobre esta pergunta</h2><span class="spacer"></span>${tag('lake')}</div>
      <div class="about">
        ${campo('Texto completo', `“${esc(q.texto)}”<br><span class="muted">Item ${q.id} · tema ${esc(q.tema)}</span>`)}
        ${campo('Quem responde', esc(q.quem.join(', ')))}
        ${campo('Peso na nota', `${q.peso}% da nota do componente <span class="muted">(valor fictício; o peso real está no dicionário)</span>`, 'peso')}
        ${campo('Escala e polaridade', q.polaridade === 'direta'
          ? '5 alternativas, de “concordo totalmente” (10 pontos) a “discordo totalmente” (0). Maior é melhor.'
          : 'Pergunta sobre um problema: concordar é ruim. Por isso a pontuação é invertida e 10 continua sendo a melhor situação.', 'escala')}
        ${campo('Aparece no relatório da escola como', `${esc(det.eixo.nome)} › ${esc(det.comp)} › ${esc(q.tema)}`)}
      </div>
    </section>`;
  }

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER.explorar = function (state) {
    const eixo = DATA.EIXOS.find((e) => e.id === state.ui.eixo) || DATA.EIXOS[0];
    if (!eixo.componentes.includes(state.ui.comp)) state.ui.comp = eixo.componentes[0];
    const det = DATA.detalhe(state.f, state.ui.comp, state.ui.publicos);
    return `
      <div class="page-q"><h1>Por que esta nota?</h1><p>Desça do eixo até a alternativa e escolha o que medir. Chega aqui pelo botão “Ver todas as perguntas” ou pela aba.</p></div>
      <div class="grid">
        <div class="span-3">${arvore(state)}</div>
        <div class="span-6">${tabela(state, det)}</div>
        <div class="span-3">${sobre(state, det)}</div>
      </div>`;
  };
})();
