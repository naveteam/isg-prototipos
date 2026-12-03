/* Componentes de interface reutilizáveis. Cada um corresponde a um visual nativo do Power BI
   (ver escopo, seção 4). Sem bibliotecas externas: SVG e HTML desenhados aqui. */
(function () {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function icon(name, cls) {
    const p = (window.ICONS || {})[name] || '';
    return `<svg class="icon ${cls || ''}" viewBox="0 0 32 32" aria-hidden="true">${p}</svg>`;
  }

  const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf0 = new Intl.NumberFormat('pt-BR');
  const f1 = (v) => nf1.format(v);
  const f0 = (v) => nf0.format(v);
  const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + f1(Math.abs(v));

  /* Variação: seta e cor juntas. Sem dado anterior, diz isso em texto. */
  function delta(v, ref, label, opts) {
    opts = opts || {};
    if (ref == null) {
      return `<span class="delta flat">${icon('information')}${opts.semRef || 'Sem ano anterior comparável'}</span>`;
    }
    const d = Math.round((v - ref) * 10) / 10;
    const cls = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
    const ic = d > 0 ? icon('caret--up') : d < 0 ? icon('caret--down') : '';
    const unit = opts.unit || '';
    return `<span class="delta ${cls}">${ic}<span class="num">${signed(d)}${unit}</span>&nbsp;${label}<span class="ref num">&nbsp;(${opts.fmt ? opts.fmt(ref) : f1(ref)})</span></span>`;
  }

  /* Botão (i): abre a explicação do elemento. O texto vem de window.TIPS. */
  function info(key) {
    return `<button class="info-btn" data-tip="${esc(key)}" aria-label="O que é este dado?" aria-expanded="false">${icon('information')}</button>`;
  }

  /* Marcador de anotação da proposta (M1 a M15) e etiqueta de status do dado */
  const note = (m) => `<span class="note" title="Mudança ${m} da proposta">${m}</span>`;
  const tag = (kind) => {
    const map = { parcial: 'Dado parcial', lake: 'Já existe no lake', novo: 'Dado novo' };
    return `<span class="note-tag ${kind}" title="Anotação da proposta: situação do dado no lake">${map[kind]}</span>`;
  };

  function legendItem(color, label, kind) {
    const style = kind === 'dash' ? '' : `background:${color}`;
    return `<span class="lg"><i class="${kind || ''}" style="${style}"></i>${label}</span>`;
  }

  /* Barra de 0 a 10 com marca do Brasil */
  function scaleBar(v, brasil) {
    return `<div class="scale"><div class="scale-bar" role="img" aria-label="Nota ${f1(v)} de 10; média Brasil ${f1(brasil)}">
      <div class="fill" style="width:${v * 10}%"></div><div class="mark" style="left:calc(${brasil * 10}% - 1px)"></div></div>
      <div class="scale-ticks"><span>0</span><span>5</span><span>10</span></div></div>`;
  }

  /* Barras horizontais com marca do Brasil (Top N) */
  function hbars(items, opts) {
    opts = opts || {};
    const maxC = opts.maxChars || 26;
    const precisaQuebrar = opts.wrap && items.some((it) => it.nome.length > maxC);
    // Largura do rótulo ajustada ao texto mais longo (cerca de 7,6 px por caractere a 14 px), até o limite pedido
    const maxLen = Math.max(...items.map((it) => Math.min(it.nome.length, precisaQuebrar ? Math.ceil(it.nome.length / 2) + 4 : maxC)));
    const labelW = opts.autoLabel ? Math.max(80, Math.min(opts.labelW || 260, Math.round(maxLen * 7.6 + 18))) : (opts.labelW || 150);
    const w = opts.width || 380, rowH = precisaQuebrar ? 46 : 34, top = 4;
    const chartW = w - labelW - 40;
    const off = precisaQuebrar ? 6 : 0; // centraliza a barra na linha mais alta
    const h = items.length * rowH + top;
    const x = (v) => labelW + (v / 10) * chartW;
    let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(opts.aria || '')}">`;
    items.forEach((it, i) => {
      const y = top + i * rowH;
      if (opts.onClick) s += `<g class="bar-hit ${it.sel ? 'sel' : ''}" data-set="${opts.onClick}" data-val="${esc(it.sel ? '' : it.nome)}" role="button" aria-pressed="${!!it.sel}"><rect x="0" y="${y}" width="${w}" height="${rowH - 2}" fill="${it.sel ? '#FCE4F1' : 'transparent'}"/>`;
      const max = opts.maxChars || 26;
      let lines = [it.nome];
      if (it.nome.length > max) {
        // quebra em duas linhas no espaço mais perto do meio, em vez de cortar o texto
        const ws = it.nome.split(' '); let best = 1, bestD = 1e9;
        for (let k = 1; k < ws.length; k++) { const d = Math.abs(ws.slice(0, k).join(' ').length - it.nome.length / 2); if (d < bestD) { bestD = d; best = k; } }
        lines = precisaQuebrar ? [ws.slice(0, best).join(' '), ws.slice(best).join(' ')] : [it.nome.slice(0, max - 1) + '…'];
      }
      const ty = lines.length > 1 ? y + 13 + off - 8 : y + 17 + off;
      s += `<text x="${labelW - 10}" y="${ty}" text-anchor="end" font-size="14" fill="#1E1A26"><title>${esc(it.nome)}</title>${lines.map((l, li) => `<tspan x="${labelW - 10}" dy="${li ? 16 : 0}">${esc(l)}</tspan>`).join('')}</text>`;
      s += `<rect x="${labelW}" y="${y + 6 + off}" width="${chartW}" height="16" fill="#F0F0F0"/>`;
      s += `<rect x="${labelW}" y="${y + 6 + off}" width="${(it.nota / 10) * chartW}" height="16" fill="${opts.color || '#5B2BA8'}"><title>${esc(it.nome)}: ${f1(it.nota)} (Brasil ${f1(it.brasil)})</title></rect>`;
      s += `<rect x="${x(it.brasil) - 1}" y="${y + 2 + off}" width="2" height="24" fill="#0A7FA6"/>`;
      s += `<text x="${x(Math.max(it.nota, it.brasil)) + 6}" y="${y + 18 + off}" font-size="14" font-weight="600" fill="#1E1A26">${f1(it.nota)}</text>`;
      if (opts.onClick) s += '</g>';
    });
    return s + '</svg>';
  }

  /* Barras divergentes a partir do zero (altas e quedas) */
  function divbars(items, opts) {
    opts = opts || {};
    const w = opts.width || 380, rowH = 30, labelW = opts.labelW || 150, top = 4;
    const chartW = w - labelW - 16;
    const max = Math.max(1, ...items.map((i) => Math.abs(i.d)));
    const zero = labelW + chartW / 2;
    const scale = (chartW / 2 - 34) / max;
    const h = items.length * rowH + top;
    let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(opts.aria || '')}">`;
    s += `<line x1="${zero}" y1="0" x2="${zero}" y2="${h}" stroke="#8D8D8D" stroke-width="1"/>`;
    items.forEach((it, i) => {
      const y = top + i * rowH;
      const len = Math.abs(it.d) * scale;
      const up = it.d >= 0;
      const color = up ? '#12805C' : '#C8381A';
      s += `<text x="${labelW - 10}" y="${y + 16}" text-anchor="end" font-size="14" fill="#1E1A26">${esc(it.nome)}</text>`;
      s += `<rect x="${up ? zero : zero - len}" y="${y + 5}" width="${len}" height="16" fill="${color}"><title>${esc(it.nome)}: ${signed(it.d)}</title></rect>`;
      s += `<text x="${up ? zero + len + 6 : zero - len - 6}" y="${y + 17}" text-anchor="${up ? 'start' : 'end'}" font-size="14" font-weight="600" fill="${color}">${up ? '▲' : '▼'} ${signed(it.d)}</text>`;
    });
    return s + '</svg>';
  }

  /* ---------- Tooltip do (i) ---------- */
  let openTip = null;
  function closeTip() {
    if (!openTip) return;
    openTip.btn.setAttribute('aria-expanded', 'false');
    openTip.el.remove();
    openTip = null;
  }
  function showTip(btn) {
    const key = btn.dataset.tip;
    if (openTip && openTip.btn === btn) { closeTip(); return; }
    closeTip();
    const t = (window.TIPS || {})[key] || { t: 'Explicação a escrever', p: ['Texto ainda não definido para: ' + key] };
    const el = document.createElement('div');
    el.className = 'tip';
    el.setAttribute('role', 'dialog');
    el.innerHTML = `<h4>${esc(t.t)}</h4>${(t.p || []).map((x) => `<p>${x}</p>`).join('')}`
      + (t.ressalva ? `<p class="caveat">${icon('warning--alt')}<span>${t.ressalva}</span></p>` : '')
      + (t.fonte ? `<div class="src">${t.fonte}</div>` : '');
    const canvas = document.querySelector('.canvas');
    canvas.appendChild(el);
    const zoom = parseFloat(canvas.style.zoom || 1);
    const cb = canvas.getBoundingClientRect(), bb = btn.getBoundingClientRect();
    let left = (bb.left - cb.left) / zoom - 8;
    const top = (bb.bottom - cb.top) / zoom + 6;
    const maxLeft = canvas.offsetWidth - el.offsetWidth - 16;
    if (left > maxLeft) left = (bb.right - cb.left) / zoom - el.offsetWidth + 8;
    el.style.left = Math.max(16, left) + 'px';
    el.style.top = top + 'px';
    btn.setAttribute('aria-expanded', 'true');
    openTip = { btn, el };
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.info-btn');
    if (b) { e.stopPropagation(); showTip(b); return; }
    if (openTip && !e.target.closest('.tip')) closeTip();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTip(); });

  /* Anel de cobertura com ícone no centro (no Power BI: rosca nativa com 2 fatias e um ícone sobreposto) */
  function donut(pct, iconName, opts) {
    opts = opts || {};
    const size = opts.size || 88, sw = opts.stroke || 9, r = (size - sw) / 2, c = 2 * Math.PI * r;
    const dash = (Math.max(0, Math.min(100, pct)) / 100) * c;
    return `<div class="donut" style="width:${size}px;height:${size}px" role="img" aria-label="${esc(opts.aria || pct + '%')}">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#E0E0E0" stroke-width="${sw}"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${opts.color || '#5B2BA8'}" stroke-width="${sw}"
          stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      </svg>${icon(iconName, 'donut-ic')}</div>`;
  }

  /* Barra 100% empilhada (Likert, satisfação, NPS) */
  function stack(pcts, colors, opts) {
    opts = opts || {};
    return `<div class="stack" style="height:${opts.h || 18}px" role="img" aria-label="${esc(opts.aria || '')}">${pcts.map((p, i) =>
      `<span style="width:${p}%;background:${colors[i]};color:${opts.fg ? opts.fg[i] : '#fff'}" title="${esc((opts.labels || [])[i] || '')}: ${p}%">${p >= (opts.minLabel || 9) ? p + '%' : ''}</span>`).join('')}</div>`;
  }

  /* Tooltip flutuante ao passar o mouse (página de tooltip do Power BI) */
  let floatEl = null;
  function floatShow(html, ev) {
    const canvas = document.querySelector('.canvas');
    if (!floatEl) { floatEl = document.createElement('div'); floatEl.className = 'tip tip-float'; }
    if (floatEl.parentNode !== canvas) canvas.appendChild(floatEl);
    floatEl.innerHTML = html;
    const zoom = parseFloat(canvas.style.zoom || 1), cb = canvas.getBoundingClientRect();
    let left = (ev.clientX - cb.left) / zoom + 16;
    if (left + floatEl.offsetWidth > canvas.offsetWidth - 16) left = (ev.clientX - cb.left) / zoom - floatEl.offsetWidth - 16;
    floatEl.style.left = left + 'px';
    floatEl.style.top = ((ev.clientY - cb.top) / zoom + 14) + 'px';
  }
  function floatHide() { if (floatEl) floatEl.remove(); }
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest && e.target.closest('[data-hover]');
    if (!t) { floatHide(); return; }
    const fn = (window.HOVERS || {})[t.dataset.hover];
    if (fn) floatShow(fn(t.dataset), e);
  });

  window.UI = { esc, icon, f1, f0, signed, delta, info, note, tag, legendItem, scaleBar, hbars, divbars, closeTip, stack, floatHide, donut };
})();
