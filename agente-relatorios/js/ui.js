/* Peças de interface reutilizadas pelas três páginas. */
(function () {
  const E = window.ENGINE;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function icon(name, cls) {
    const p = (window.ICONS || {})[name] || '';
    return `<svg class="icon ${cls || ''}" viewBox="0 0 32 32" aria-hidden="true">${p}</svg>`;
  }

  const pad = (n) => String(n).padStart(2, '0');
  function fmtDate(iso) { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; }
  function fmtTime(iso) { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

  /* Frase do pedido: cada trecho ligado a um bloco ganha a cor da família do bloco */
  function sentenceHTML(s, opts) {
    opts = opts || {};
    return `<p class="sentence ${opts.small ? 'small' : ''}">${E.sentence(s).map((p) => (p.slot
      ? `<span class="tok ${p.pend ? 'pend' : ''} ${(opts.flash || []).includes(p.slot) ? 'flash' : ''}" data-fam="${E.SLOT[p.slot].fam}" data-tok="${p.slot}">${esc(p.t)}</span>`
      : esc(p.t))).join('')}</p>`;
  }

  /* Data de atualização da base no momento em que o relatório foi gerado (opts.snap = bases da versão) */
  function dataBase(x, snap) {
    const b = (snap || []).find((y) => y.nome === x.label) || (snap || []).find((y) => y.id === x.id);
    return b && b.atualizada ? `<span class="bd-date">· atualizada em ${esc(b.atualizada.slice(0, 5))}</span>` : '';
  }
  function badgesHTML(s, opts) {
    opts = opts || {};
    const b = E.bases(s);
    if (!b.length) return '';
    return `<div class="badges">${opts.label === false ? '' : `<span class="badges-lbl">${esc(opts.labelText || 'Bases usadas neste relatório')}:</span>`}${b.map((x) =>
      `<a class="base-badge" href="#/bases?id=${x.id}" title="Ver a base">${icon('data--base')}${esc(x.label)}${dataBase(x, opts.snap)}${x.nova ? '<span class="new">NOVA</span>' : ''}</a>`).join('')}</div>`;
  }

  function checksHTML(s) {
    const c = E.checks(s);
    if (!c.length) return '';
    return `<div class="checks">${c.map((x) => `<div class="chk ${x.k}">${icon(x.k === 'aviso' ? 'warning--alt' : 'information')}<span>${esc(x.t)}</span></div>`).join('')}</div>`;
  }

  /* Os blocos do pedido. readonly: só leitura (detalhe de Meus relatórios). */
  function blocksHTML(s, opts) {
    opts = opts || {};
    const empty = !s.medida && !(s._amb || []).length && !(s.ufs || []).length && !(s.anos || []).length;
    // Campos com padrão aparecem já preenchidos (marcados como "padrão") para o usuário ver o que será assumido
    if (!opts.readonly && !empty) s = E.applyDefaults(E.clone(s));
    const rows = E.SLOTS.filter((slot) => E.visible(s, slot) || (empty && ['medida', 'publicos', 'ufs', 'anos', 'comparar', 'agrupar'].includes(slot.key)));
    return `<div class="blk-list ${opts.mini ? 'mini' : ''}">${rows.map((slot, idx) => {
      const k = slot.key;
      const pills = E.pills(s, k);
      const optional = !slot.req;
      const isEmpty = !pills.length || (k === 'filtro' && s.filtro === 'todas');
      if (opts.readonly && optional && isEmpty) return '';
      const assumed = (s._assumed || []).includes(k);
      let vals = '';
      if (!pills.length && !optional) {
        let lbl = 'a definir';
        if (k === 'ufs' && (s._amb || []).includes('sp')) lbl = 'São Paulo: estado ou capital?';
        if (k === 'medida' && (s._amb || []).includes('detrator')) lbl = '“detratoras”: em que sentido?';
        if (k === 'foco') lbl = 'Escolha até onde descer: eixo, componente, item ou pergunta';
        vals = opts.readonly ? `<span class="pill ro pend">${lbl}</span>` : `<button class="pill pend" data-edit="${k}">${lbl}${icon('chevron--down')}</button>`;
      } else if (optional && isEmpty) {
        vals = opts.readonly ? '' : `<button class="pill add" data-edit="${k}">${icon('add')}adicionar</button>`;
      } else {
        vals = pills.map((p) => (opts.readonly
          ? `<span class="pill ro">${esc(p.label)}</span>`
          : `<button class="pill" data-edit="${k}" aria-expanded="false" title="Trocar">${esc(p.label)}${assumed ? '<span class="dflt">padrão</span>' : ''}${icon('chevron--down')}</button>`)).join('');
        if (!opts.readonly && slot.multi) {
          const left = E.optsOf(s, k).filter((o) => !o.disabled && !(s[k] || []).includes(o.v));
          if (left.length && !(s[k] || []).some((v) => ['nenhuma', 'ponderado'].includes(v))) vals += `<button class="pill add" data-edit="${k}" title="Adicionar">${icon('add')}</button>`;
        }
      }
      const cls = ['blk', optional ? 'optional' : '', optional && isEmpty ? 'empty' : '', empty ? 'ghost' : '', (opts.flash || []).includes(k) ? 'flash' : '', !pills.length && !optional && !opts.readonly ? 'needs' : ''].join(' ');
      return `<div class="${cls}" data-fam="${slot.fam}" data-slot="${k}" style="--i:${idx}"><div class="blk-kw">${esc(slot.kw)}</div><div class="blk-vals">${vals}</div></div>`;
    }).join('')}</div>`;
  }

  /* "Sobre o relatório": as seções de ENGINE.about, em pares rótulo e valor */
  function aboutHTML(secs) {
    return `<div class="about">${secs.map((x) => `<section class="about-sec"><h4>${esc(x.t)}</h4><dl class="rep-facts">${x.rows.map((r) => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl></section>`).join('')}</div>`;
  }

  /* Consulta SQL ilustrativa com realce de sintaxe (aba Consulta do Novo relatório e aba SQL gerado dos detalhes) */
  function sqlHTML(spec, caption) {
    const raw = esc(E.sql(spec));
    const hl = raw.replace(/(&#39;|')[^']*'/g, (m) => `<span class="s">${m}</span>`)
      .replace(/\b(SELECT|FROM|JOIN|LEFT JOIN|ON|WHERE|AND|IN|GROUP BY|HAVING|COUNT|DISTINCT|AS|ORDER BY)\b/g, '<span class="k">$1</span>')
      .replace(/^(--.*)$/gm, '<span class="c">$1</span>');
    return `<div class="sql-cap">${icon('information')}<span>${caption}</span></div><pre class="sql">${hl}</pre>`;
  }

  /* Opções de uma pergunta (no chat e no editor de bloco usam o mesmo desenho) */
  function optionsHTML(options, sel, multi, attrs) {
    return `<div class="ask-opts" role="${multi ? 'group' : 'radiogroup'}">${options.map((o, i) => {
      const on = sel.map(String).includes(String(o.v));
      const grp = o.group && (i === 0 || options[i - 1].group !== o.group) ? `<div class="opt-group" role="presentation">${esc(o.group)}</div>` : '';
      return `${grp}<button class="opt" ${attrs}="${esc(o.v)}" role="${multi ? 'checkbox' : 'radio'}" aria-checked="${on}" ${o.disabled ? 'disabled' : ''}>
        <span class="ind ${multi ? '' : 'radio'}">${multi && on ? icon('checkmark') : ''}</span>
        <span><span class="opt-l">${esc(o.label)}${o.rec ? '<span class="rec">Recomendado</span>' : ''}</span>${o.desc ? `<span class="opt-d">${esc(o.desc)}</span>` : ''}</span>
      </button>`;
    }).join('')}</div>`;
  }

  /* Aviso flutuante */
  let toastTimer = null;
  function toast(html, action, opts) {
    opts = opts || {};
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const el = document.createElement('div');
    el.className = 'toast' + (opts.erro ? ' erro' : ''); el.setAttribute('role', 'status');
    el.innerHTML = `${icon(opts.erro ? 'warning--alt--filled' : 'checkmark--filled', 'icon-20')}<div class="t">${html}</div>${action ? `<button class="btn btn-ghost btn-sm" data-toast-act>${esc(action.label)}</button>` : ''}<button class="icon-btn x" data-toast-x aria-label="Fechar">${icon('close')}</button>`;
    document.body.appendChild(el);
    el.querySelector('[data-toast-x]').onclick = () => el.remove();
    if (action) el.querySelector('[data-toast-act]').onclick = () => { el.remove(); action.fn(); };
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 9000);
  }

  window.UI = { esc, icon, fmtDate, fmtTime, aboutHTML, sentenceHTML, badgesHTML, checksHTML, blocksHTML, optionsHTML, sqlHTML, toast };
})();
