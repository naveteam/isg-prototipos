/* Motor do agente, sem LLM: entende o pedido por regras (palavras-chave), guarda o pedido como
   uma estrutura de campos (os "blocos") e gera a partir dela a frase, as bases, a prévia da planilha,
   os pontos de atenção e a consulta. Num produto real, só a função parse() seria trocada por um LLM
   que devolve a mesma estrutura; todo o resto continua igual. */
(function () {
  const D = window.DATA;
  const norm = (s) => ' ' + String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[“”"?!.,;:()]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const nf0 = new Intl.NumberFormat('pt-BR');
  const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const joinE = (arr) => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' e ' + arr[arr.length - 1]);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const MEDIDAS = {
    notas: { label: 'Notas da PADI', group: 'Notas', desc: 'Nota de 0 a 10 do indicador geral, dos eixos, dos componentes e dos itens', base: 'notas' },
    nps: { label: 'NPS', group: 'Opinião', desc: 'Quanto recomendam a escola: % de promotores menos % de detratores', base: 'nps' },
    satisfacao: { label: 'Satisfação por item', group: 'Opinião', desc: 'Média da escala de concordância de cada item, professores e equipe gestora', base: 'satisfacao' },
    alternativas: { label: 'Respostas por alternativa', group: 'Opinião', desc: 'Quantas pessoas marcaram cada opção de cada pergunta', base: 'alternativas' },
    participacao: { label: 'Participação', group: 'Participação', desc: 'Quantas pessoas responderam, quantas eram esperadas e o % de participação', base: 'participacao' },
  };
  const ABRIR = { jornada: 'Jornada 7h e 9h', oferta: 'Tipo de oferta', implantacao: 'Ano de implantação', inse: 'INSE' };
  const AGRUPAR = { escola: 'Escola', regional: 'Regional', estado: 'Estado' };
  const SAIDA = { 'uma-aba': 'Excel, uma aba', 'aba-publico': 'Excel, uma aba por público', 'aba-ano': 'Excel, uma aba por ano' };
  const FILTRO = { todas: 'Todas', criticas: 'Abaixo da média do estado', referencia: 'Acima da média do estado', 'nps-negativo': 'Com NPS negativo' };
  const CRUZAR = { ideb: 'IDEB e SAEB 2023', avaliacoes: 'Avaliações estaduais', sonho: 'Projetos do Sonho Grande' };
  const EXCLUSIVOS = ['nenhuma', 'ponderado', 'todas', 'em', 'fora'];

  /* ---------- Os blocos: um campo por cláusula do pedido ---------- */
  const SLOTS = [
    { key: 'medida', kw: 'Medir', fam: 'oque', req: true,
      q: 'O que você quer medir?', opts: () => Object.entries(MEDIDAS).map(([v, m]) => ({ v, label: m.label, group: m.group, desc: m.desc })) },
    { key: 'foco', kw: 'No nível', fam: 'oque', req: true, show: (s) => ['notas', 'alternativas'].includes(s.medida),
      q: (s) => (s.medida === 'notas' ? 'Até onde descer na nota?' : 'De quais perguntas?'),
      help: 'Eixo, componente, item ou pergunta. Para descer mais, use o bloco “No nível”.',
      opts: (s) => focoNivel(s, []).entries.map((e) => ({ v: focoKey(e.foco || { nivel: 'eixo', eixo: e.name }), label: e.kind === 'go' ? 'Eixo: ' + e.label : e.label, desc: e.kind === 'go' ? 'Todo o eixo, ' + e.desc : e.desc })) },
    { key: 'publicos', kw: 'De quem', fam: 'quem', multi: true, req: true,
      q: 'De quais públicos?', help: 'Pode marcar mais de um. Cada público vira uma coluna ou uma aba.',
      opts: (s) => {
        const base = (s.medida === 'satisfacao' ? ['professores', 'gestores'] : ['estudantes', 'professores', 'gestores']).map((v) => ({ v, label: D.PUBLICOS[v] }));
        return s.medida === 'notas' ? [{ v: 'ponderado', label: 'Nota ponderada entre públicos', desc: 'Como no painel de resultados' }].concat(base) : base;
      } },
    { key: 'ufs', kw: 'Onde', fam: 'quem', multi: true, req: true,
      q: 'De quais redes?', help: 'Pode marcar mais de uma.',
      opts: () => Object.entries(D.UFS).map(([v, u]) => ({ v, label: u.nome, desc: nf0.format(u.escolas) + ' escolas' })) },
    { key: 'etapa', kw: 'Etapa', fam: 'quem', req: true, def: 'EM Integral',
      q: 'De qual etapa?', opts: () => D.ETAPAS.map((v) => ({ v, label: v })).concat([{ v: 'Todas', label: 'Todas as etapas' }]) },
    { key: 'implantacao', kw: 'Implantação', fam: 'quem', multi: true, def: [],
      q: 'Quais escolas, pelo tempo de programa?', help: 'Opcional. Marque só em implantação, sem elas, ou um ou mais anos de implantação (2019 a 2025).',
      opts: () => [{ v: 'todas', label: 'Todas as escolas', desc: 'Sem recorte por implantação' },
        { v: 'em', label: 'Só escolas em implantação', desc: `Entraram de ${D.EM_IMPLANTACAO_DESDE} em diante` },
        { v: 'fora', label: 'Sem as escolas em implantação', desc: `Entraram antes de ${D.EM_IMPLANTACAO_DESDE}` }]
        .concat(D.IMPL_ANOS.slice().reverse().map((a) => ({ v: a, label: 'Implantação em ' + a, desc: a === D.IMPL_ANOS[0] ? 'Primeiro ano do programa' : '' }))) },
    { key: 'anos', kw: 'Quando', fam: 'quando', multi: true, req: true,
      q: 'De qual período?', help: 'Marque um ano ou mais. Com dois ou mais, dá para comparar.',
      opts: () => D.ANOS.slice().reverse().map((a) => ({ v: a, label: 'Ciclo ' + a, desc: a === 2023 ? 'Outra versão do instrumento' : (a === 2025 ? 'Mais recente' : '') })) },
    { key: 'comparar', kw: 'Comparar com', fam: 'quando', multi: true, req: true,
      q: 'Comparar com o quê?', help: 'Pode marcar mais de uma referência.',
      opts: (s) => {
        const n = (s.anos || []).length, a = Math.max(...(s.anos || [2025]));
        return [n >= 2 ? { v: 'anos', label: n > 2 ? 'Evolução entre os anos' : 'Um ano com o outro', desc: 'Variação de um ciclo para o seguinte', rec: true }
          : { v: 'anterior', label: 'Ano anterior', desc: `Traz ${a - 1} ao lado de ${a}` },
        { v: 'estado', label: 'Média do estado', desc: 'Referência da própria rede' },
        { v: 'brasil', label: 'Média Brasil', desc: 'Referência de todas as redes' },
        { v: 'nenhuma', label: 'Sem comparação', desc: 'Só o valor do período' }];
      } },
    { key: 'escolas', kw: 'Considerar', fam: 'quando', req: true, show: (s) => (s.comparar || []).some((c) => c === 'anos' || c === 'anterior'),
      q: 'Na comparação entre anos, quais escolas entram?', help: 'Muda o resultado: escolas entram e saem da pesquisa de um ano para o outro.',
      opts: () => [{ v: 'mesmas', label: 'Só as mesmas escolas em todos os anos', desc: 'Comparação justa: sai quem não respondeu em algum ano', rec: true },
        { v: 'todas', label: 'Todas as escolas de cada ano', desc: 'Usa quem respondeu em cada ciclo, mesmo que o grupo mude' }] },
    { key: 'agrupar', kw: 'Uma linha por', fam: 'entrega', req: true,
      q: 'Cada linha da planilha é o quê?', opts: (s) => [
        { v: 'escola', label: 'Uma linha por escola', desc: 'Detalhe máximo, com INEP' },
        { v: 'regional', label: 'Uma linha por regional', desc: 'Consolidado por regional' },
        { v: 'estado', label: 'Uma linha por estado', desc: (s.ufs || []).length > 1 ? 'Bom para comparar redes' : 'Só o consolidado da rede' }] },
    { key: 'abrir', kw: 'Abrir por', fam: 'entrega', multi: true, def: [],
      q: 'Quer abrir por algum recorte da escola?', opts: () => Object.entries(ABRIR).map(([v, label]) => ({ v, label })) },
    { key: 'filtro', kw: 'Só escolas', fam: 'oque', def: 'todas', show: (s) => s.agrupar === 'escola',
      q: 'Quais escolas entram?', opts: (s) => Object.entries(FILTRO).filter(([v]) => v !== 'nps-negativo' || s.medida === 'nps').map(([v, label]) => ({ v, label })) },
    { key: 'cruzar', kw: 'Cruzar com', fam: 'cruzar', multi: true, def: [],
      q: 'Cruzar com outra base?', opts: (s) => [
        { v: 'ideb', label: 'IDEB e SAEB por escola', desc: s.agrupar && s.agrupar !== 'escola' ? 'Só com uma linha por escola' : 'Base nova', disabled: s.agrupar && s.agrupar !== 'escola' },
        { v: 'avaliacoes', label: 'Avaliações estaduais', desc: 'Em breve', disabled: true },
        { v: 'sonho', label: 'Projetos do Sonho Grande', desc: 'Em breve', disabled: true }] },
    { key: 'saida', kw: 'Entregar em', fam: 'entrega', req: true, def: 'uma-aba',
      q: 'Como quer a planilha?', opts: () => Object.entries(SAIDA).map(([v, label]) => ({ v, label })) },
  ];
  const SLOT = Object.fromEntries(SLOTS.map((x) => [x.key, x]));
  const ASK = ['medida', 'foco', 'ufs', 'anos', 'publicos', 'comparar', 'escolas', 'agrupar'];

  const visible = (s, slot) => !slot.show || slot.show(s);
  const has = (s, k) => { const v = s[k]; return Array.isArray(v) ? v.length > 0 : v != null && v !== ''; };
  const optsOf = (s, k) => { const o = SLOT[k].opts; return typeof o === 'function' ? o(s) : o; };

  /* ---------- "No nível": um caminho na hierarquia eixo > componente > item > pergunta ----------
     foco = { nivel, eixo?, componente?, item?, pergunta? }. nivel: 'geral', 'componentes' (todos), 'todas' (todas as
     perguntas), 'eixo', 'componente', 'item' ou 'pergunta'. É JSON puro (vai para o localStorage). Specs antigos
     guardavam uma string ('geral', 'componentes', nome de componente); normFoco converte. */
  const EST = D.ESTRUTURA;
  const eixosNomes = () => Object.keys(EST);
  function normFoco(f) {
    if (f == null || f === '') return null;
    if (typeof f === 'string') {
      if (f === 'geral' || f === 'componentes' || f === 'todas') return { nivel: f };
      if (EST[f]) return { nivel: 'eixo', eixo: f };
      if (D.EIXO_DE[f]) return { nivel: 'componente', eixo: D.EIXO_DE[f], componente: f };
      return null;
    }
    if (typeof f !== 'object') return null;
    if (['geral', 'componentes', 'todas'].includes(f.nivel)) return { nivel: f.nivel };
    const comp0 = f.componente && D.EIXO_DE[f.componente] ? f.componente : null;
    const eixo = comp0 ? D.EIXO_DE[comp0] : (EST[f.eixo] ? f.eixo : null);
    if (!eixo) return null;
    const out = { nivel: 'eixo', eixo };
    if (!comp0 || f.nivel === 'eixo') return out;
    out.nivel = 'componente'; out.componente = comp0;
    const it = f.item && EST[eixo][comp0][f.item] ? f.item : null;
    if (!it || f.nivel === 'componente') return out;
    out.nivel = 'item'; out.item = it;
    if (f.pergunta && EST[eixo][comp0][it].includes(f.pergunta) && f.nivel === 'pergunta') { out.nivel = 'pergunta'; out.pergunta = f.pergunta; }
    return out;
  }
  const focoCaminho = (f) => (f && ['eixo', 'componente', 'item', 'pergunta'].includes(f.nivel) ? [f.eixo, f.componente, f.item, f.pergunta].filter(Boolean) : []);
  const focoUltimo = (f) => { const c = focoCaminho(normFoco(f)); return c.length ? c[c.length - 1] : ''; };
  const focoNome = (f) => { f = normFoco(f); return !f ? '' : f.nivel === 'geral' ? 'Indicador geral' : f.nivel === 'componentes' ? 'Todos os componentes' : f.nivel === 'todas' ? 'Todas as perguntas' : focoUltimo(f); };
  /* Pílula do bloco: caminho curto com "›" */
  function focoLabel(f) {
    f = normFoco(f); if (!f) return '';
    if (f.nivel === 'geral') return 'Indicador geral e eixos';
    if (f.nivel === 'componentes') return 'Todos os componentes';
    if (f.nivel === 'todas') return 'Todas as perguntas';
    return (f.nivel === 'eixo' ? 'Eixo ' : '') + focoCaminho(f).join(' › ');
  }
  const focoKey = (f) => (['geral', 'componentes', 'todas'].includes(f.nivel) ? f.nivel : f.nivel + ':' + focoCaminho(f).join('|'));
  function focoFromKey(k) {
    if (['geral', 'componentes', 'todas'].includes(k)) return { nivel: k };
    const [nivel, rest] = String(k).split(':'); const p = (rest || '').split('|');
    return normFoco({ nivel, eixo: p[0], componente: p[1], item: p[2], pergunta: p[3] });
  }
  /* Perguntas que estão dentro do foco (para a prévia fictícia) */
  function focoPerguntas(f) {
    f = normFoco(f); const out = [];
    if (!f || !['eixo', 'componente', 'item', 'pergunta'].includes(f.nivel)) return out;
    Object.entries(EST[f.eixo]).forEach(([c, itens]) => {
      if (f.componente && f.componente !== c) return;
      Object.entries(itens).forEach(([it, ps]) => { if (f.item && f.item !== it) return; ps.forEach((p) => { if (!f.pergunta || f.pergunta === p) out.push(p); }); });
    });
    return out;
  }
  /* Um nível da cascata do popover. nav = caminho já aberto ([] raiz, [eixo], [eixo, componente], [eixo, componente, item]).
     entries: kind 'sel' escolhe aquele ponto; kind 'go' desce um nível. Para Notas a cascata para no item. */
  function focoNivel(s, nav) {
    const alt = s.medida === 'alternativas';
    const [eixo, comp, item] = nav; const entries = [];
    const plural = (n, u, p) => n + ' ' + (n === 1 ? u : p);
    if (!eixo) {
      if (alt) entries.push({ kind: 'sel', label: 'Todas as perguntas', desc: 'Cerca de 500 itens, base longa', foco: { nivel: 'todas' } });
      else entries.push({ kind: 'sel', label: 'Indicador geral e os 4 eixos', desc: 'Uma nota geral e uma por eixo', foco: { nivel: 'geral' } },
        { kind: 'sel', label: 'Todos os componentes', desc: 'Os ' + D.COMPONENTES.length + ' componentes dos 4 eixos', foco: { nivel: 'componentes' } });
      eixosNomes().forEach((e) => entries.push({ kind: 'go', name: e, label: e, desc: plural(Object.keys(EST[e]).length, 'componente', 'componentes') }));
    } else if (!comp) {
      entries.push({ kind: 'sel', label: 'Todo o eixo', desc: alt ? 'Perguntas dos componentes deste eixo' : 'A nota do eixo ' + eixo, foco: { nivel: 'eixo', eixo } });
      Object.keys(EST[eixo]).forEach((c) => entries.push({ kind: 'go', name: c, label: c, desc: plural(Object.keys(EST[eixo][c]).length, 'item', 'itens') }));
    } else if (!item) {
      entries.push({ kind: 'sel', label: 'Todo o componente', desc: alt ? 'Perguntas dos itens deste componente' : 'A nota do componente ' + comp, foco: { nivel: 'componente', eixo, componente: comp } });
      Object.entries(EST[eixo][comp]).forEach(([it, ps]) => entries.push(alt
        ? { kind: 'go', name: it, label: it, desc: plural(ps.length, 'pergunta', 'perguntas') }
        : { kind: 'sel', label: it, desc: 'Só este item', foco: { nivel: 'item', eixo, componente: comp, item: it } }));
    } else {
      entries.push({ kind: 'sel', label: 'Todo o item', desc: 'As ' + EST[eixo][comp][item].length + ' perguntas do item', foco: { nivel: 'item', eixo, componente: comp, item } });
      EST[eixo][comp][item].forEach((p) => entries.push({ kind: 'sel', label: p, desc: '', foco: { nivel: 'pergunta', eixo, componente: comp, item, pergunta: p } }));
    }
    return { nav, entries };
  }
  /* Alias de um nome (singular e plural, sem acento) para achar no texto */
  const plur = (w) => (/ao$/.test(w) ? w.slice(0, -2) + 'oes' : /al$/.test(w) ? w.slice(0, -2) + 'ais' : /(s|is)$/.test(w) ? w : w + 's');
  function aliases(nome) {
    const base = norm(nome).trim(), w = base.split(' '), out = new Set([base]);
    out.add([plur(w[0])].concat(w.slice(1)).join(' '));
    out.add(w.slice(0, -1).concat(plur(w[w.length - 1])).join(' '));
    if (/[^i]s$/.test(w[w.length - 1])) out.add(w.slice(0, -1).concat(w[w.length - 1].slice(0, -1)).join(' '));
    return [...out];
  }
  /* A palavra como a pessoa escreveu (com acento), para citar na nota "Entendi X como Y" */
  function quote(raw, normPhrase, fallback) {
    const clean = (x) => norm(x).trim();
    const target = clean(normPhrase), n = target.split(' ').length, words = String(raw).split(/\s+/).filter(Boolean);
    for (let i = 0; i + n <= words.length; i++) {
      const win = words.slice(i, i + n).join(' ');
      if (clean(win) === target) return win.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    }
    return fallback || normPhrase;
  }
  /* Acha eixo, componente ou item no texto (o mais fundo vence) */
  function findFoco(t) {
    const hit = (nome) => aliases(nome).find((a) => t.includes(' ' + a + ' '));
    for (const [eixo, comps] of Object.entries(EST)) for (const [comp, itens] of Object.entries(comps)) for (const it of Object.keys(itens)) {
      const a = hit(it); if (a) return { foco: { nivel: 'item', eixo, componente: comp, item: it }, hit: a };
    }
    for (const c of D.COMPONENTES) { const a = hit(c); if (a) return { foco: { nivel: 'componente', eixo: D.EIXO_DE[c], componente: c }, hit: a }; }
    for (const e of eixosNomes()) { const a = hit(e); if (a) return { foco: { nivel: 'eixo', eixo: e }, hit: a }; }
    if (/indicador geral|\beixos?\b/.test(t)) return { foco: { nivel: 'geral' }, hit: null };
    if (/todos os componentes|por componente/.test(t)) return { foco: { nivel: 'componentes' }, hit: null };
    return { foco: null, hit: null };
  }
  const focoPhrase = (f) => (f.nivel === 'eixo' ? 'o eixo ' + f.eixo : f.nivel === 'componente' ? `o componente ${f.componente} (eixo ${f.eixo})` : `o item ${f.item} (${f.componente})`);

  /* ---------- Implantação: filtro por ano em que a escola entrou no programa ---------- */
  function normImpl(v) {
    v = (v || []).filter((x) => x != null);
    if (v.includes('todas')) return [];
    const ex = v.find((x) => x === 'em' || x === 'fora');
    if (ex) return [ex];
    return [...new Set(v.map(Number).filter((a) => D.IMPL_ANOS.includes(a)))].sort();
  }
  const implAnosDe = (s) => { const v = normImpl(s.implantacao); return v.includes('em') ? D.IMPL_ANOS.filter((a) => a >= D.EM_IMPLANTACAO_DESDE) : v.includes('fora') ? D.IMPL_ANOS.filter((a) => a < D.EM_IMPLANTACAO_DESDE) : v; };
  /* Parte das escolas que sobra com o filtro (fictício: média das redes escolhidas, pesada pelo nº de escolas) */
  function implFrac(s) {
    const anos = implAnosDe(s); if (!anos.length) return 1;
    const ufs = s.municipio ? ['SP'] : ((s.ufs || []).length ? s.ufs : Object.keys(D.UFS));
    let tot = 0, ok = 0;
    ufs.forEach((u) => { const p = D.implPorUF(u), w = D.UFS[u].escolas; tot += w; ok += w * anos.reduce((n, a) => n + p[a], 0); });
    return tot ? ok / tot : 1;
  }
  function implTexto(s) {
    const v = normImpl(s.implantacao);
    return v.includes('em') ? 'só escolas em implantação' : v.includes('fora') ? 'sem as escolas em implantação' : v.length ? 'só escolas com implantação em ' + joinE(v.map(String)) : '';
  }

  function empty() {
    return { medida: null, foco: null, publicos: [], ufs: [], municipio: null, etapa: null, implantacao: [], anos: [], comparar: [], escolas: null,
      agrupar: null, abrir: [], filtro: null, cruzar: [], saida: null, _amb: [], _assumed: [] };
  }

  /* Limpa campos que deixaram de fazer sentido depois de uma mudança */
  function normalize(s) {
    s._amb = s._amb || []; s._assumed = s._assumed || [];
    s.anos = (s.anos || []).map(Number).sort();
    s.foco = ['notas', 'alternativas'].includes(s.medida) ? normFoco(s.foco) : null;
    if (s.foco) {
      if (s.medida === 'notas' && (s.foco.nivel === 'todas' || s.foco.nivel === 'pergunta')) s.foco = s.foco.nivel === 'todas' ? null : normFoco({ nivel: 'item', eixo: s.foco.eixo, componente: s.foco.componente, item: s.foco.item });
      else if (s.medida === 'alternativas' && s.foco.nivel === 'geral') s.foco = null;
      else if (s.medida === 'alternativas' && s.foco.nivel === 'componentes') s.foco = { nivel: 'todas' };
    }
    if (s._ambFoco) s._ambFoco = normFoco(s._ambFoco);
    s.implantacao = normImpl(s.implantacao);
    if (s.medida !== 'notas') s.publicos = (s.publicos || []).filter((p) => p !== 'ponderado');
    if (s.medida === 'satisfacao') s.publicos = s.publicos.filter((p) => p !== 'estudantes');
    if (s.publicos.includes('ponderado') && s.publicos.length > 1) s.publicos = s._lastAdd === 'ponderado' ? ['ponderado'] : s.publicos.filter((p) => p !== 'ponderado');
    let c = s.comparar || [];
    if (s.anos.length >= 2) c = c.map((x) => (x === 'anterior' ? 'anos' : x)); else c = c.map((x) => (x === 'anos' ? 'anterior' : x));
    c = [...new Set(c)];
    if (c.includes('nenhuma') && c.length > 1) c = s._lastAdd === 'nenhuma' ? ['nenhuma'] : c.filter((x) => x !== 'nenhuma');
    s.comparar = c;
    if (!visible(s, SLOT.escolas)) s.escolas = null;
    if (s.agrupar && s.agrupar !== 'escola') { s.filtro = null; s.cruzar = (s.cruzar || []).filter((x) => x !== 'ideb'); }
    if (s.filtro === 'nps-negativo' && s.medida !== 'nps') s.filtro = 'criticas';
    if (s.municipio && !(s.ufs.length === 1 && s.ufs[0] === 'SP')) s.municipio = null;
    delete s._lastAdd;
    return s;
  }
  function unassume(s, k) { s._assumed = (s._assumed || []).filter((x) => x !== k); }

  /* Preenche o que tem padrão e marca como "assumido" (o usuário vê e pode trocar) */
  function applyDefaults(s) {
    SLOTS.forEach((slot) => {
      if (slot.def === undefined || !visible(s, slot)) return;
      if (!has(s, slot.key) && !(Array.isArray(slot.def) && Array.isArray(s[slot.key]) && s._touched && s._touched.includes(slot.key))) {
        s[slot.key] = clone(slot.def);
        if (slot.req && !s._assumed.includes(slot.key)) s._assumed.push(slot.key);
      }
    });
    return s;
  }

  function setValue(s, key, val) {
    const slot = SLOT[key];
    if (slot.multi) {
      const add = Array.isArray(val) ? val : [val];
      const ex = add.find((v) => EXCLUSIVOS.includes(v));
      s[key] = ex ? [ex] : add.filter((v) => !EXCLUSIVOS.includes(v));
    } else s[key] = val;
    unassume(s, key);
    (s._touched = s._touched || []).includes(key) || s._touched.push(key);
    return normalize(s);
  }

  /* ---------- Leitura do texto livre ---------- */
  /* Termos que o agente já entende por outro nome: a nota mostra a tradução */
  function SINONIMOS_APLICAR(t, raw, s, notes) {
    D.SINONIMOS.forEach((x) => {
      const m = t.match(x.padrao);
      if (m && s.medida === x.medida) notes.push(`Entendi “${quote(raw, m[0].trim(), x.termo)}” como ${x.como}.`);
    });
  }

  function parse(raw, s0) {
    const s = clone(s0); s._amb = s._amb || []; s._assumed = s._assumed || [];
    const t = norm(raw);
    const changed = new Set(), notes = [];
    const removing = /\b(tira|tirar|tire|remove|remover|retire|exclui|excluir|sem os|sem as|sem o|sem a)\b/.test(t);
    const adding = /\b(inclui|incluir|inclua|adiciona|adicionar|adicione|acrescenta|acrescente|tambem|junto com)\b/.test(t);
    const mark = (k) => { changed.add(k); unassume(s, k); (s._touched = s._touched || []).includes(k) || s._touched.push(k); };
    const setMulti = (k, vals, force) => {
      if (!vals.length) return;
      let cur = s[k] || [];
      if (removing && !force) cur = cur.filter((v) => !vals.includes(v));
      else if (adding || force === 'add') { cur = [...new Set([...cur, ...vals])]; s._lastAdd = vals[0]; } else cur = vals.slice();
      s[k] = cur; mark(k);
    };
    const setOne = (k, v) => { if (JSON.stringify(s[k]) !== JSON.stringify(v)) { s[k] = v; mark(k); } else mark(k); };

    // Implantação: lida primeiro, para o ano de implantação não virar ano da PADI
    let tp = t; // texto sem os trechos de ano de implantação
    const YS = '(20\\d\\d(?:\\s*(?:,|e|ou)\\s*20\\d\\d)*)';
    const reA = new RegExp('implant\\w*\\s+(?:de |em |no ano de |a partir de |desde )?' + YS);
    const reB = new RegExp('(?:entraram|entrou|ingressaram|ingressou|iniciaram|comecaram|aderiram)(?:\\s+\\w+){0,3}?\\s+(?:em|no ano de)\\s+' + YS);
    const mi = t.match(reA) || t.match(reB);
    let implOk = false, implAnos = [];
    if (mi) {
      tp = t.replace(mi[0], ' ');
      const todos = (mi[1].match(/20\d\d/g) || []).map(Number);
      implAnos = todos.filter((a) => D.IMPL_ANOS.includes(a));
      if (todos.length > implAnos.length) notes.push(`A implantação nas bases vai de ${D.IMPL_ANOS[0]} a ${D.IMPL_ANOS[D.IMPL_ANOS.length - 1]}. ${todos.filter((a) => !D.IMPL_ANOS.includes(a)).join(', ')} ficou de fora.`);
      if (implAnos.length) { s.implantacao = implAnos; mark('implantacao'); implOk = true; notes.push(`Entendi “${quote(raw, mi[0].trim(), mi[0].trim())}” como Implantação em ${joinE(implAnos.map(String))}.`); }
    }
    if (!implOk) {
      const mf = t.match(/(?:sem|tira|tirar|tire|exceto|menos|exclui\w*|fora d\w+)\s+(?:as |os )?(?:escolas\s+)?(?:em\s+)?implantacao|ja implantadas|escolas consolidadas/);
      const me = t.match(/escolas?\s+(?:que estao\s+|ainda\s+)?em implantacao|em fase de implantacao|recem[ -]implantadas|escolas novas no programa/);
      if (mf) { s.implantacao = ['fora']; mark('implantacao'); implOk = true; notes.push(`Entendi “${quote(raw, mf[0].trim(), mf[0].trim())}” como Implantação: sem as escolas em implantação.`); }
      else if (me) { s.implantacao = ['em']; mark('implantacao'); implOk = true; notes.push(`Entendi “${quote(raw, me[0].trim(), me[0].trim())}” como Implantação: só escolas em implantação.`); }
    }
    const abrirImpl = /(?:por|separando por|aberto por|abrir por|dividido por|quebrado por|agrupado por)\s+(?:o\s+)?(?:ano de\s+)?implantacao/.test(t);
    if (!implOk && !abrirImpl && /implantacao|implementacao/.test(t) && !(s.implantacao || []).length && !(s.abrir || []).includes('implantacao') && !s._amb.includes('implantacao')) s._amb.push('implantacao');

    // O que medir (e o caso ambíguo "detratoras em <componente>")
    const ff = findFoco(t), foco = ff.foco;
    const detrator = /detrator/.test(t);
    const focoComp = foco && ['eixo', 'componente', 'item'].includes(foco.nivel) ? foco : null;
    if (detrator && focoComp) {
      if (!s._amb.includes('detrator')) s._amb.push('detrator');
      s._ambFoco = focoComp; changed.add('medida');
    } else if (/\bnps\b|promotor|recomend|detrator/.test(t)) setOne('medida', 'nps');
    else if (/satisf/.test(t)) setOne('medida', 'satisfacao');
    else if (/particip|adesao|respondentes|quantos responderam|taxa de resposta/.test(t)) setOne('medida', 'participacao');
    else if (/alternativa|likert|por pergunta|respostas? (das|de cada|por) pergunta|respostas por/.test(t)) setOne('medida', 'alternativas');
    else if (/\bnotas?\b|indicador|\beixos?\b|componente/.test(t) || focoComp || (!s.medida && /\bpadi\b|resultado/.test(t))) {
      if (!s.medida || s.medida !== 'alternativas' || /\bnotas?\b/.test(t)) setOne('medida', 'notas');
    }
    if (foco && ['notas', 'alternativas'].includes(s.medida) && !(detrator && focoComp)) {
      setOne('foco', foco);
      if (focoComp && ff.hit) notes.push(`Entendi “${quote(raw, ff.hit, focoCaminho(foco).pop())}” como ${focoPhrase(foco)}.`);
    } else if (focoComp && ff.hit && !(detrator && focoComp) && !(s.medida === 'satisfacao' && foco.componente === 'Satisfação')) {
      notes.push(`“${quote(raw, ff.hit, ff.hit)}” só vale para notas e respostas por alternativa. ${s.medida ? 'Em ' + MEDIDAS[s.medida].label + ' ele não entra no pedido.' : 'Diga se quer a nota ou as respostas.'}`);
    }
    SINONIMOS_APLICAR(t, raw, s, notes);

    // Públicos
    const pubs = [];
    if (/estudante|aluno/.test(t)) pubs.push('estudantes');
    if (/professor|docente/.test(t)) pubs.push('professores');
    if (/equipe gestora|\bgestores\b|\bgestor\b|diretor/.test(t)) pubs.push('gestores');
    if (/todos os publicos|todos os perfis|os tres publicos/.test(t)) pubs.push('estudantes', 'professores', 'gestores');
    if (/ponderad/.test(t)) pubs.push('ponderado');
    setMulti('publicos', [...new Set(pubs)]);

    // Onde
    const ufs = [];
    const siglaRe = /\b(AL|CE|ES|MA|MG|MT|PB|PE|PI|SP)\b/g; let m;
    while ((m = siglaRe.exec(raw))) ufs.push(m[1]);
    [['sp', 'SP'], ['mt', 'MT'], ['pb', 'PB'], ['pi', 'PI'], ['mg', 'MG']].forEach(([a, b]) => { if (new RegExp('\\b' + a + '\\b').test(t)) ufs.push(b); });
    Object.entries(D.UFS).forEach(([sig, u]) => {
      const n = norm(u.nome).trim();
      if (sig === 'SP') return;
      if (t.includes(' ' + n + ' ') || (sig === 'MG' && /\bminas\b/.test(t))) ufs.push(sig);
    });
    const fora = [];
    D.UFS_FORA.forEach((nome) => {
      const n = norm(nome).trim();
      if (n === 'para') { if (/\bPará\b/i.test(raw) || /\b(no|do|estado do|rede do) para\b/.test(t)) fora.push(nome); }
      else if (t.includes(' ' + n + ' ')) fora.push(nome);
    });
    if (fora.includes('Mato Grosso do Sul')) { for (let k = ufs.indexOf('MT'); k >= 0; k = ufs.indexOf('MT')) ufs.splice(k, 1); }
    if (fora.length) notes.push(`${fora.length > 1 ? joinE(fora) + ' ainda não estão nas bases da PADI' : fora[0] + ' ainda não está nas bases da PADI'}. As disponíveis são ${Object.keys(D.UFS).join(', ')}.`);
    let capital = false;
    if (/sao paulo/.test(t)) {
      if (/(cidade|municipio|capital) de sao paulo|capital paulista|so a capital/.test(t)) { capital = true; ufs.push('SP'); }
      else if (/(estado|rede( estadual)?) de sao paulo|rede paulista|estado de sp/.test(t)) ufs.push('SP');
      else if (!ufs.includes('SP')) { if (!s._amb.includes('sp')) s._amb.push('sp'); changed.add('ufs'); }
    }
    let muni = null;
    Object.entries(D.UFS).forEach(([sig, u]) => u.munis.forEach((mu) => {
      if (mu === 'São Paulo') return;
      if (t.includes(' ' + norm(mu).trim() + ' ')) muni = { sig, mu };
    }));
    if (muni) { notes.push(`Por enquanto o recorte é por rede ou pela capital de SP. Considerei a rede de ${D.UFS[muni.sig].nome}; o recorte só de ${muni.mu} depende do cadastro de municípios.`); ufs.push(muni.sig); }
    if (/todos os estados|todas as redes|todas as ufs/.test(t)) ufs.push(...Object.keys(D.UFS));
    if (ufs.length) {
      s.municipio = capital ? 'São Paulo' : null;
      setMulti('ufs', [...new Set(ufs)]);
      if (ufs.includes('SP')) s._amb = s._amb.filter((a) => a !== 'sp');
    }

    // Etapa
    if (/\bef2\b|fundamental|anos finais/.test(t)) setOne('etapa', 'EF2 Integral');
    else if (/transicao/.test(t)) setOne('etapa', 'EM em transição');
    else if (/ensino medio|\bem integral\b|\bemi\b/.test(t)) setOne('etapa', 'EM Integral');
    else if (/todas as etapas|ambas as etapas/.test(t)) setOne('etapa', 'Todas');

    // Quando
    let anos = [];
    const range = tp.match(/\b(202[3-5])\s*(a|ate|-)\s*(202[3-5])\b/);
    if (range) for (let a = +range[1]; a <= +range[3]; a++) anos.push(a);
    else anos = (tp.match(/\b202[3-5]\b/g) || []).map(Number);
    if (!anos.length && /serie historica|historico|evolucao|ao longo dos anos/.test(t)) anos = D.ANOS.slice();
    if (!anos.length && /ultimo ciclo|ciclo mais recente|ultimo ano|mais recente/.test(t)) anos = [2025];
    if (/\b2026\b/.test(tp)) notes.push('O ciclo 2026 ainda não foi aplicado. O mais recente disponível é 2025.');
    if (/\b20(1\d|2[0-2])\b/.test(tp) && !/ideb|saeb/.test(tp)) notes.push('A PADI nas bases começa em 2023. Anos anteriores não estão disponíveis.');
    const compWord = /compar|\bcontra\b|versus|\bvs\b|\bx\b|em relacao|frente a|variacao|evolu|cresc|serie|com o ano/.test(t);
    if (anos.length) setMulti('anos', [...new Set(anos)], compWord && (s.anos || []).length && anos.length === 1 && !/(troca|muda|so|apenas|em vez)/.test(t) ? 'add' : undefined);

    // Comparar
    const cmp = [];
    if (/brasil|nacional/.test(t)) cmp.push('brasil');
    if (/media (do |da )?(estado|rede)|media estadual/.test(t)) cmp.push('estado');
    if (/ano anterior|ano passado/.test(t)) cmp.push('anterior');
    if ((compWord || /serie historica|evolucao/.test(t)) && (s.anos || []).length >= 2) cmp.push('anos');
    if (/sem compar/.test(t)) cmp.push('nenhuma');
    if (cmp.length) setMulti('comparar', [...new Set(cmp)], (s.comparar || []).length && !/(troca|muda|so|apenas|em vez)/.test(t) && !cmp.includes('nenhuma') ? 'add' : undefined);
    if (/mesmas escolas|escolas em comum|responderam (nos|em) (dois|todos os|ambos)/.test(t)) setOne('escolas', 'mesmas');
    else if (/todas as escolas de cada ano|todas as que responderam/.test(t)) setOne('escolas', 'todas');

    // Linha da planilha
    if (/por escola|quais escolas|cada escola|escola a escola|lista de escolas|escolas que|escolas sao/.test(t)) setOne('agrupar', 'escola');
    else if (/por regional|regionais|por diretoria|\bgre\b/.test(t)) setOne('agrupar', 'regional');
    else if (/por estado|por uf|consolidado|estado inteiro|visao do estado|comparar (as )?redes/.test(t)) setOne('agrupar', 'estado');

    // Abrir por
    const ab = [];
    if (/jornada|\b7h\b|\b9h\b|7 horas|9 horas|carga horaria/.test(t)) ab.push('jornada');
    if (/tecnic|propedeut|tipo de oferta|\boferta\b/.test(t)) ab.push('oferta');
    if (abrirImpl) ab.push('implantacao');
    if (/\binse\b|\bnse\b|socioecon/.test(t)) ab.push('inse');
    setMulti('abrir', ab, removing ? undefined : 'add');

    // Cruzar
    if (/ideb|saeb/.test(t)) { setMulti('cruzar', ['ideb'], removing ? undefined : 'add'); if (!removing && !s.agrupar) setOne('agrupar', 'escola'); }
    if (/saresp|avaliac(ao|oes) (estadua|propria)|prova estadual/.test(t)) notes.push('A base de avaliações estaduais (SARESP e outras) ainda está em preparação. Previsão: 1º trimestre de 2027.');
    if (/sonho grande/.test(t)) notes.push('A base de projetos do Sonho Grande ainda está em levantamento com a área.');

    // Filtro de escolas
    if (!(detrator && focoComp)) {
      if (/nps negativo/.test(t)) setOne('filtro', 'nps-negativo');
      else if (/abaixo da media|criticas?\b|piores/.test(t)) setOne('filtro', 'criticas');
      else if (/acima da media|referencia|melhores/.test(t)) setOne('filtro', 'referencia');
    }

    // Formato
    if (/aba(s)? (por|para cada) publico|uma aba (por|para cada) publico/.test(t)) setOne('saida', 'aba-publico');
    else if (/aba(s)? (por|para cada) ano/.test(t)) setOne('saida', 'aba-ano');
    else if (/uma aba so|uma unica aba|aba unica|tudo (junto|numa aba)/.test(t)) setOne('saida', 'uma-aba');

    // Jargão de Operações: o agente não segue calado, pergunta o que a pessoa quis dizer
    normalize(s);
    D.JARGAO.forEach((j) => {
      if (!j.padrao.test(t) || (j.quando && !j.quando(s))) return;
      const id = 'jargao:' + j.id;
      if (!s._amb.includes(id)) s._amb.push(id);
    });
    return { spec: s, changed: [...changed], notes };
  }

  /* ---------- Dúvidas que o agente ainda precisa tirar ---------- */
  function questions(s) {
    const out = [];
    if (s._amb.includes('detrator')) {
      const c = s._ambFoco ? focoUltimo(s._ambFoco) : 'o componente';
      out.push({ id: 'amb-detrator', amb: 'detrator', fam: 'oque', head: 'Ambiguidade', title: `“Detratoras” pode querer dizer coisas diferentes. Qual delas?`,
        options: [
          { v: 'nota', label: `Nota baixa em ${c}`, desc: `Escolas com nota de ${c} abaixo da média do estado`, rec: true },
          { v: 'alt', label: 'Muitas respostas negativas', desc: `% de quem marcou as alternativas mais baixas nas perguntas de ${c}` },
          { v: 'nps', label: 'NPS negativo', desc: 'Mais detratores que promotores. É o NPS geral da escola, sem recorte por componente' }] });
    }
    if (s._amb.includes('sp')) {
      out.push({ id: 'amb-sp', amb: 'sp', fam: 'quem', head: 'Ambiguidade', title: 'Quando você diz São Paulo, é a rede estadual inteira ou só a capital?',
        options: [
          { v: 'uf', label: 'Rede estadual de São Paulo', desc: `${nf0.format(D.UFS.SP.escolas)} escolas em todo o estado`, rec: true },
          { v: 'capital', label: 'Só o município de São Paulo', desc: `${nf0.format(D.ESCOLAS_CAPITAL_SP)} escolas na capital` }] });
    }
    if (s._amb.includes('implantacao')) {
      out.push({ id: 'amb-implantacao', amb: 'implantacao', fam: 'quem', head: 'Ambiguidade', title: 'Você quer filtrar pelas escolas em implantação ou abrir a planilha por ano de implantação?',
        options: [
          { v: 'filtrar', label: 'Filtrar as escolas', desc: 'Só entram as escolas em implantação. Dá para escolher anos no bloco Implantação', rec: true },
          { v: 'abrir', label: 'Abrir a planilha por ano de implantação', desc: 'Todas as escolas entram, com o ano de implantação como coluna ou aba' }] });
    }
    s._amb.filter((a) => a.startsWith('jargao:')).forEach((a) => {
      const j = D.JARGAO.find((x) => 'jargao:' + x.id === a); if (!j) return;
      const [A, B] = anosPar(s), f = (x) => x.replace(/\{a\}/g, A).replace(/\{b\}/g, B);
      out.push({ id: 'amb-' + a.replace(':', '-'), amb: a, termo: j.termo, fam: 'quando', head: j.tipo, title: f(j.pergunta),
        options: j.opcoes.map((o) => ({ v: o.v, label: f(o.label), desc: f(o.desc || ''), rec: !!o.rec })) });
    });
    ASK.forEach((k) => {
      const slot = SLOT[k];
      if (!visible(s, slot) || has(s, k)) return;
      if (k === 'ufs' && s._amb.includes('sp')) return;
      if (k === 'medida' && s._amb.includes('detrator')) return;
      if (k === 'foco' && s._amb.includes('detrator')) return;
      out.push({ id: k, slot: k, fam: slot.fam, head: slot.kw, multi: !!slot.multi, title: typeof slot.q === 'function' ? slot.q(s) : slot.q, help: slot.help, options: optsOf(s, k) });
    });
    return out;
  }

  /* Os dois anos de que o termo fala: o mais recente do pedido e o anterior (ou os dois do pedido) */
  function anosPar(s) {
    const a = (s.anos || []).slice().sort();
    if (a.length >= 2) return [a[a.length - 1], a[a.length - 2]];
    const A = a.length ? a[0] : 2025;
    return A > D.ANOS[0] ? [A, A - 1] : [A + 1, A];
  }
  function answer(s0, q, vals) {
    const s = clone(s0);
    if (q.amb && q.amb.startsWith('jargao:')) {
      s._amb = s._amb.filter((a) => a !== q.amb);
      const j = D.JARGAO.find((x) => 'jargao:' + x.id === q.amb), o = j && j.opcoes.find((x) => x.v === vals[0]);
      const touch = (k) => { unassume(s, k); (s._touched = s._touched || []).includes(k) || s._touched.push(k); };
      if (o && o.efeito === 'comparar-anos') {
        const [A, B] = anosPar(s);
        if ((s.anos || []).length < 2) s.anos = [B, A].sort();
        s.comparar = (s.comparar || []).filter((c) => !['nenhuma', 'anterior', 'anos'].includes(c)).concat('anos'); touch('anos'); touch('comparar');
      } else if (o && (o.efeito === 'comparar-estado' || o.efeito === 'comparar-brasil')) {
        const r = o.efeito === 'comparar-estado' ? 'estado' : 'brasil';
        s.comparar = [...new Set((s.comparar || []).filter((c) => c !== 'nenhuma').concat(r))]; touch('comparar');
      } else if (o && o.efeito === 'medida-participacao') { s.medida = 'participacao'; touch('medida'); }
      return normalize(s);
    }
    if (q.amb === 'implantacao') {
      s._amb = s._amb.filter((a) => a !== 'implantacao');
      if (vals[0] === 'filtrar') { s.implantacao = ['em']; (s._touched = s._touched || []).includes('implantacao') || s._touched.push('implantacao'); }
      else { s.abrir = [...new Set((s.abrir || []).concat('implantacao'))]; unassume(s, 'abrir'); (s._touched = s._touched || []).includes('abrir') || s._touched.push('abrir'); }
      return normalize(s);
    }
    if (q.amb === 'detrator') {
      s._amb = s._amb.filter((a) => a !== 'detrator');
      const c = normFoco(s._ambFoco); delete s._ambFoco;
      if (vals[0] === 'nota') { s.medida = 'notas'; s.foco = c; s.filtro = 'criticas'; }
      if (vals[0] === 'alt') { s.medida = 'alternativas'; s.foco = c; s.filtro = 'criticas'; }
      if (vals[0] === 'nps') { s.medida = 'nps'; s.filtro = 'nps-negativo'; }
      if (!s.agrupar) s.agrupar = 'escola';
      return normalize(s);
    }
    if (q.amb === 'sp') {
      s._amb = s._amb.filter((a) => a !== 'sp');
      s.ufs = [...new Set([...(s.ufs || []), 'SP'])];
      s.municipio = vals[0] === 'capital' ? 'São Paulo' : null;
      if (vals[0] === 'capital') s.ufs = ['SP'];
      return normalize(s);
    }
    if (q.slot === 'foco') return setValue(s, 'foco', focoFromKey(vals[0]));
    return setValue(s, q.slot, SLOT[q.slot].multi ? vals : vals[0]);
  }
  /* Nota curta depois de responder uma dúvida de termo: "Entendi “delta” como a variação 2024 → 2025." */
  function noteFor(q, vals, spec) {
    if (!q.amb || !q.amb.startsWith('jargao:')) return null;
    const j = D.JARGAO.find((x) => 'jargao:' + x.id === q.amb), o = j && j.opcoes.find((x) => x.v === vals[0]);
    if (!o || !o.entende) return null;
    const [A, B] = anosPar(spec);
    return `Entendi “${j.termo}” como ${o.entende.replace(/\{a\}/g, A).replace(/\{b\}/g, B)}.`;
  }

  /* ---------- Rótulos dos valores (pílulas dos blocos) ---------- */
  function ufLabel(s) {
    if (s.municipio) return [{ v: 'SP', label: 'Município de ' + s.municipio }];
    return (s.ufs || []).map((u) => ({ v: u, label: (s.ufs.length > 2 ? u : 'Rede de ' + D.UFS[u].nome) }));
  }
  function pills(s, k) {
    const v = s[k];
    if (k === 'ufs') return ufLabel(s);
    if (k === 'medida') return v ? [{ v, label: MEDIDAS[v].label }] : [];
    if (k === 'foco') { const f = normFoco(v); return f ? [{ v: focoKey(f), label: focoLabel(f) }] : []; }
    if (k === 'implantacao') return normImpl(v).map((x) => ({ v: x, label: x === 'em' ? 'Só escolas em implantação' : x === 'fora' ? 'Sem as escolas em implantação' : 'Implantação em ' + x }));
    if (k === 'publicos') return (v || []).map((p) => ({ v: p, label: p === 'ponderado' ? 'Ponderada entre públicos' : D.PUBLICOS[p] }));
    if (k === 'etapa') return v ? [{ v, label: v === 'Todas' ? 'Todas as etapas' : v }] : [];
    if (k === 'anos') return (v || []).map((a) => ({ v: a, label: String(a) }));
    if (k === 'comparar') return (v || []).map((c) => ({ v: c, label: { anos: (s.anos || []).length > 2 ? 'Evolução entre os anos' : 'Entre os anos', anterior: 'Ano anterior (' + (Math.max(...s.anos) - 1) + ')', estado: 'Média do estado', brasil: 'Média Brasil', nenhuma: 'Sem comparação' }[c] }));
    if (k === 'escolas') return v ? [{ v, label: v === 'mesmas' ? 'Só as mesmas escolas' : 'Todas de cada ano' }] : [];
    if (k === 'agrupar') return v ? [{ v, label: AGRUPAR[v] }] : [];
    if (k === 'abrir') return (v || []).map((a) => ({ v: a, label: ABRIR[a] }));
    if (k === 'filtro') return v ? [{ v, label: FILTRO[v] }] : [];
    if (k === 'cruzar') return (v || []).map((c) => ({ v: c, label: CRUZAR[c] }));
    if (k === 'saida') return v ? [{ v, label: SAIDA[v] }] : [];
    return [];
  }

  /* ---------- A frase do pedido, em pedaços ligados aos blocos ---------- */
  function sentence(s) {
    const out = [];
    // Depois de um trecho pendente que já termina em "?", não repete a pontuação (evita "?." e "?,").
    const P = (t) => { const prev = out[out.length - 1]; if (prev && prev.pend && /\?\)?$/.test(prev.t)) t = t.replace(/^[.,]/, ''); out.push({ t }); }; const T = (slot, t, pend) => out.push({ slot, t, pend });
    const anos = s.anos || [];
    const anosTxt = anos.length === 3 ? '2023 a 2025' : joinE(anos.map(String));
    if (!s.medida) T('medida', 'o que medir?', true);
    else if (s.medida === 'nps') T('medida', 'O NPS');
    else if (s.medida === 'notas') {
      const f = normFoco(s.foco);
      if (!f) T('medida', 'As notas da PADI');
      else T('medida', f.nivel === 'geral' ? 'O indicador geral e as notas dos 4 eixos' : f.nivel === 'componentes' ? 'As notas de todos os componentes'
        : f.nivel === 'eixo' ? 'A nota do eixo ' + f.eixo : f.nivel === 'componente' ? 'A nota de ' + f.componente : `A nota do item ${f.item} (${f.componente})`);
    } else if (s.medida === 'alternativas') {
      const f = normFoco(s.foco);
      T('medida', 'As respostas por alternativa' + (!f ? '' : f.nivel === 'todas' ? ' de todas as perguntas' : f.nivel === 'eixo' ? ' das perguntas do eixo ' + f.eixo : f.nivel === 'componente' ? ' das perguntas de ' + f.componente
        : f.nivel === 'item' ? ` das perguntas do item ${f.item} (${f.componente})` : ` da pergunta “${f.pergunta}”`));
    }
    else if (s.medida === 'satisfacao') T('medida', 'A satisfação por item');
    else T('medida', 'A participação e o número de respondentes');
    const pubs = s.publicos || [];
    if (pubs[0] === 'ponderado') { P(', '); T('publicos', 'ponderada entre os públicos'); P(','); }
    else if (pubs.length) { P(' de '); T('publicos', joinE(pubs.map((p) => D.PUBLICOS[p].toLowerCase()))); }
    else { P(' de '); T('publicos', 'quais públicos?', true); }
    P(' das escolas ');
    T('etapa', s.etapa ? (s.etapa === 'Todas' ? 'de todas as etapas' : 'de ' + s.etapa) : 'de EM Integral');
    if (s.municipio) { P(' do '); T('ufs', 'município de ' + s.municipio); }
    else if ((s.ufs || []).length) { P(s.ufs.length > 1 ? ' das redes de ' : ' da rede de '); T('ufs', joinE(s.ufs.map((u) => (s.ufs.length > 2 ? u : D.UFS[u].nome)))); }
    else { P(' de '); T('ufs', s._amb && s._amb.includes('sp') ? 'São Paulo (estado ou capital?)' : 'qual rede?', true); }
    P(anos.length === 3 ? ', de ' : ', em '); anos.length ? T('anos', anosTxt) : T('anos', 'qual período?', true);
    const c = s.comparar || [];
    if (!c.length) { P(', comparando com '); T('comparar', 'o quê?', true); }
    else if (c[0] === 'nenhuma') { P(', '); T('comparar', 'sem comparação'); }
    else {
      const bits = c.map((x) => ({ anos: anos.length > 2 ? 'a evolução ano a ano' : 'um ano com o outro', anterior: 'com ' + (Math.max(...anos) - 1), estado: 'com a média do estado', brasil: 'com a média Brasil' }[x]));
      P(', comparando '); T('comparar', joinE(bits));
    }
    if (visible(s, SLOT.escolas)) {
      if (s.escolas === 'mesmas') { P(', '); T('escolas', 'só nas escolas que responderam em todos os anos'); }
      else if (s.escolas === 'todas') { P(', '); T('escolas', 'com todas as escolas de cada ano'); }
      else { P(' '); T('escolas', 'com quais escolas?', true); }
    }
    P('. Uma linha por '); s.agrupar ? T('agrupar', AGRUPAR[s.agrupar].toLowerCase()) : T('agrupar', 'escola, regional ou estado?', true);
    if ((s.abrir || []).length) { P(', aberto por '); T('abrir', joinE(s.abrir.map((a) => ABRIR[a].toLowerCase().replace('inse', 'INSE')))); }
    if (implTexto(s)) { P(', '); T('implantacao', implTexto(s)); }
    if (s.filtro && s.filtro !== 'todas') { P(', só escolas '); T('filtro', FILTRO[s.filtro].toLowerCase()); }
    if ((s.cruzar || []).length) { P(', cruzado com '); T('cruzar', joinE(s.cruzar.map((x) => CRUZAR[x]))); }
    P('. Entrega em '); T('saida', (SAIDA[s.saida || 'uma-aba']).replace('Excel, ', 'Excel com ')); P('.');
    if (s.auditavel) P(' Relatório auditável, com os dados de origem e as fórmulas.');
    return out;
  }
  const sentenceText = (s) => sentence(s).map((p) => p.t).join('');

  function title(s) {
    const f = normFoco(s.foco);
    const med = s.medida === 'nps' ? 'NPS' : s.medida === 'notas' ? (!f ? 'Notas' : f.nivel === 'geral' ? 'Indicador geral' : f.nivel === 'componentes' ? 'Componentes' : focoUltimo(f))
      : s.medida === 'alternativas' ? 'Alternativas' + (f && f.nivel !== 'todas' ? ' de ' + focoUltimo(f) : '') : s.medida === 'satisfacao' ? 'Satisfação' : 'Participação';
    const extra = (s.cruzar || []).includes('ideb') ? ' x IDEB' : s.filtro && s.filtro !== 'todas' ? (s.filtro === 'referencia' ? ', escolas referência' : ', escolas críticas') : '';
    const impl = normImpl(s.implantacao), implT = impl.includes('em') ? ', em implantação' : impl.includes('fora') ? ', sem as em implantação' : impl.length ? ', implantação ' + impl.join(' e ') : '';
    const onde = s.municipio ? 'Capital SP' : (s.ufs || []).length > 3 ? s.ufs.length + ' redes' : (s.ufs || []).join(', ');
    const a = s.anos || [];
    const quando = a.length === 3 ? '2023 a 2025' : a.length === 2 ? a.join(' x ') : a.join('');
    return `${med}${extra}${implT} · ${onde} · ${quando}`;
  }

  /* ---------- Bases usadas ---------- */
  function bases(s) {
    const out = [];
    const med = s.medida && D.BASES.find((b) => b.id === MEDIDAS[s.medida].base);
    const anosB = ((s.comparar || []).includes('anterior') && (s.anos || []).length ? [Math.max(...s.anos) - 1] : []).concat(s.anos || []);
    if (med && anosB.length > 2) out.push({ id: med.id, label: `${med.nome} · ${anosB[0]} a ${anosB[anosB.length - 1]}` });
    else if (med) anosB.forEach((a) => out.push({ id: med.id, label: `${med.nome} · ${a}` }));
    if (s.medida === 'alternativas') out.push({ id: 'dicionario', label: 'Dicionário do instrumento' });
    if ((s.cruzar || []).includes('ideb')) out.push({ id: 'ideb', label: 'IDEB e SAEB por escola · 2023', nova: true });
    if (s.medida) out.push({ id: 'cadastro', label: 'Cadastro de escolas ISG' });
    return out;
  }

  /* ---------- Prévia da planilha ---------- */
  function escolasBase(s) {
    const tot = s.municipio ? D.ESCOLAS_CAPITAL_SP : (s.ufs || []).reduce((n, u) => n + D.UFS[u].escolas, 0);
    return Math.round(tot * implFrac(s)); // com filtro de implantação, só as escolas que sobram
  }
  function columns(s) {
    const anos = s.anos && s.anos.length ? s.anos : [2025];
    const key = s.agrupar === 'regional' ? ['UF', 'Regional', 'Nº de escolas'] : s.agrupar === 'estado' ? ['UF', 'Nº de escolas'] : ['INEP', 'Escola', 'Município', 'Regional'];
    if (s.agrupar === 'escola' && (s.ufs || []).length > 1) key.splice(2, 0, 'UF');
    (s.abrir || []).forEach((a) => key.push({ jornada: 'Jornada', oferta: 'Oferta', implantacao: 'Ano de implantação', inse: 'INSE' }[a]));
    if (normImpl(s.implantacao).length && s.agrupar === 'escola' && !(s.abrir || []).includes('implantacao')) key.push('Ano de implantação');
    const F = normFoco(s.foco), fNome = F && ['eixo', 'componente', 'item', 'pergunta'].includes(F.nivel) ? focoUltimo(F) : '';
    if (s.medida === 'alternativas') key.push('Pergunta', 'Alternativa');
    if (s.medida === 'satisfacao') key.push('Item avaliado');
    if (s.medida === 'notas' && F && F.nivel === 'componentes') key.push('Eixo', 'Componente');
    const pubs = (s.publicos || []).length ? s.publicos : ['ponderado'];
    const medidaCols = (ano) => {
      if (s.medida === 'nps') return [`NPS ${ano}`, `% Promotores ${ano}`, `% Detratores ${ano}`, `N ${ano}`];
      if (s.medida === 'notas') return F && F.nivel === 'geral' ? ['Indicador geral', ...D.EIXOS].map((x) => `${x} ${ano}`) : [`Nota${fNome ? ' ' + fNome : ''} ${ano}`];
      if (s.medida === 'alternativas') return [`% que marcou ${ano}`, `N que marcou ${ano}`];
      if (s.medida === 'satisfacao') return [`% Satisfeitos ${ano}`, `% Insatisfeitos ${ano}`];
      if (s.medida === 'participacao') return [`Respondentes ${ano}`, `Esperados ${ano}`, `% participação ${ano}`];
      return [`Valor ${ano}`];
    };
    const compCols = () => {
      const c = s.comparar || [], out = [];
      const prim = s.medida === 'nps' ? 'NPS' : s.medida === 'participacao' ? '% participação' : s.medida === 'alternativas' ? '% que marcou' : s.medida === 'satisfacao' ? '% Satisfeitos' : (F && F.nivel === 'geral' ? 'Indicador geral' : 'Nota');
      if (c.includes('anos')) out.push(anos.length > 2 ? `Tendência ${anos[0]} a ${anos[anos.length - 1]}` : `Variação ${anos[0]} a ${anos[1]}`);
      if (c.includes('estado')) out.push(`${prim} média do estado`, 'Diferença para o estado');
      if (c.includes('brasil')) out.push(`${prim} média Brasil`, 'Diferença para o Brasil');
      return out;
    };
    const anosVal = (s.comparar || []).includes('anterior') ? [Math.max(...anos) - 1, ...anos] : anos;
    const valCols = (pub, anosList) => {
      const sfx = pub === 'ponderado' || s.medida === 'participacao' && false ? '' : ` · ${D.PUBLICOS[pub] || ''}`;
      let cols = [];
      anosList.forEach((a) => { cols = cols.concat(medidaCols(a)); });
      if ((s.comparar || []).includes('anterior')) cols.push(`Variação ${anosList[0]} a ${anosList[anosList.length - 1]}`);
      cols = cols.concat(compCols());
      return cols.map((h) => h + (pub === 'ponderado' ? '' : sfx));
    };
    const extras = [];
    if ((s.cruzar || []).includes('ideb')) extras.push('IDEB 2023', 'Meta IDEB 2023', 'SAEB LP 2023', 'SAEB MT 2023');
    if (s.agrupar === 'escola' && s.medida !== 'participacao') extras.push('Abaixo do mínimo de respondentes');
    if (s.agrupar === 'escola' && s.medida === 'participacao') extras.push('Escola contabilizada');

    const sheets = [];
    if (s.saida === 'aba-publico' && pubs[0] !== 'ponderado') pubs.forEach((p) => sheets.push({ name: D.PUBLICOS[p], cols: key.concat(valCols(p, anosVal).map((h) => h.replace(` · ${D.PUBLICOS[p]}`, '')), extras) }));
    else if (s.saida === 'aba-ano' && anos.length > 1) anosVal.forEach((a) => sheets.push({ name: String(a), cols: key.concat(pubs.flatMap((p) => medidaCols(a).map((h) => h + (p === 'ponderado' ? '' : ` · ${D.PUBLICOS[p]}`))), extras) }));
    else sheets.push({ name: 'Dados', cols: key.concat(pubs.flatMap((p) => valCols(p, anosVal)), extras) });

    // Linhas estimadas
    let rows = s.agrupar === 'regional' ? (s.ufs || []).reduce((n, u) => n + D.UFS[u].regionais, 0) : s.agrupar === 'estado' ? (s.ufs || []).length : escolasBase(s);
    if (s.agrupar === 'regional' && s.municipio) rows = 4;
    if (s.escolas === 'mesmas' && s.agrupar === 'escola') rows = Math.round(rows * 0.92);
    if (s.filtro === 'criticas' || s.filtro === 'referencia') rows = Math.round(rows * 0.46);
    if (s.filtro === 'nps-negativo') rows = Math.round(rows * 0.12);
    if (s.agrupar !== 'escola') (s.abrir || []).forEach((a) => { rows *= { jornada: 2, oferta: 3, implantacao: 9, inse: 5 }[a]; });
    if (s.medida === 'alternativas') rows *= (!F || F.nivel === 'todas' ? 2000 : { eixo: 168, componente: 56, item: 8, pergunta: 4 }[F.nivel] || 2000);
    if (s.medida === 'satisfacao') rows *= 10;
    if (s.medida === 'notas' && F && F.nivel === 'componentes') rows *= 24;
    // "Sobre o relatório" é sempre a segunda aba; no auditável entram "Dados de origem" e "Cálculo" no fim
    const ordered = [sheets[0], { name: 'Sobre o relatório', meta: true, cols: ['Campo', 'Valor'] }].concat(sheets.slice(1));
    if (s.auditavel) { const au = audit(s, 'cols'); ordered.push({ name: au.origem.name, origem: true, cols: au.origem.cols }, { name: au.calculo.name, calculo: true, cols: au.calculo.cols }); }
    return { sheets: ordered, rows: Math.max(1, rows) };
  }

  /* ---------- Relatório auditável: dados de origem e cálculo com fórmulas do Excel ----------
     SIMULAÇÃO FICTÍCIA: depende de confirmação do time técnico (viabilidade de gerar fórmulas e de exportar as linhas de origem). */
  const ORI = 'Dados de origem';
  const colA = (i) => { let s = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  function audit(s, seed) {
    const sd = String(seed || '');
    const anos = s.anos && s.anos.length ? s.anos : [2025];
    const anosV = ((s.comparar || []).includes('anterior') ? [Math.max(...anos) - 1, ...anos] : anos).slice(0, 3);
    let pubL = (s.publicos || []).filter((p) => p !== 'ponderado'); if (!pubL.length) pubL = ['estudantes', 'professores', 'gestores'];
    pubL = pubL.slice(0, 3);
    const per = Math.max(4, Math.floor(48 / (anosV.length * pubL.length)));
    const rnd = (k) => D.hash(k + '|' + sd);
    const F = normFoco(s.foco);
    const m = s.medida || 'nps';
    const inep = (n) => 35000000 + Math.floor(D.hash('o' + n + sd) * 899999);
    const comps = F && F.nivel === 'componente' ? [F.componente] : D.COMPONENTES.slice(0, 3);
    const oriRows = [];
    const eachCombo = (fn) => { let n = 0; pubL.forEach((p) => anosV.forEach((a) => { for (let i = 0; i < per; i++) oriRows.push(fn(p, a, i, n++)); })); };
    let oriCols, keyHeads, keyRows, calc;
    const pn = (p) => D.PUBLICOS[p];
    if (m === 'nps') {
      oriCols = ['INEP', 'Público', 'Ano', 'Nota de recomendação (0 a 10)'];
      eachCombo((p, a, i, n) => [inep(n), pn(p), a, Math.min(10, Math.floor(Math.pow(rnd('n' + n), 0.55) * 11))]);
      keyHeads = ['Público', 'Ano']; keyRows = []; pubL.forEach((p) => anosV.forEach((a) => keyRows.push([pn(p), a])));
      calc = [['Respondentes', '=COUNTIFS({R:2},{C:1},{R:3},{C:2})'],
        ['Promotores (notas 9 e 10)', '=COUNTIFS({R:2},{C:1},{R:3},{C:2},{R:4},">=9")'],
        ['Neutros (notas 7 e 8)', '=COUNTIFS({R:2},{C:1},{R:3},{C:2},{R:4},">=7",{R:4},"<=8")'],
        ['Detratores (notas 0 a 6)', '=COUNTIFS({R:2},{C:1},{R:3},{C:2},{R:4},"<=6")'],
        ['% Promotores', '=ROUND({C:4}/{C:3}*100,1)'], ['% Detratores', '=ROUND({C:6}/{C:3}*100,1)'], ['NPS', '=ROUND({C:7}-{C:8},1)']];
    } else if (m === 'notas') {
      oriCols = ['INEP', 'Público', 'Ano', 'Componente', 'Nota (0 a 10)'];
      eachCombo((p, a, i, n) => [inep(n), pn(p), a, comps[i % comps.length], Math.round((4.2 + rnd('t' + n) * 5.4) * 10) / 10]);
      keyHeads = ['Componente', 'Ano']; keyRows = []; comps.forEach((c) => anosV.forEach((a) => keyRows.push([c, a])));
      calc = [['Respostas', '=COUNTIFS({R:4},{C:1},{R:3},{C:2})'], ['Nota média', '=ROUND(AVERAGEIFS({R:5},{R:4},{C:1},{R:3},{C:2}),2)']];
    } else if (m === 'alternativas') {
      const perg = (focoPerguntas(s.foco)[0]) || PERGUNTAS[0];
      oriCols = ['Respondente', 'Público', 'Ano', 'Pergunta', 'Alternativa marcada'];
      eachCombo((p, a, i, n) => ['R' + String(n + 1).padStart(3, '0'), pn(p), a, perg, ALTS[Math.floor(rnd('a' + n) * ALTS.length)]]);
      keyHeads = ['Alternativa', 'Ano']; keyRows = []; ALTS.forEach((al) => anosV.forEach((a) => keyRows.push([al, a])));
      calc = [['Marcaram', '=COUNTIFS({R:5},{C:1},{R:3},{C:2})'], ['Total da pergunta', '=COUNTIFS({R:3},{C:2})'], ['% do total da pergunta', '=ROUND({C:3}/{C:4}*100,1)']];
    } else if (m === 'satisfacao') {
      const RESP = ['Muito satisfeito', 'Satisfeito', 'Pouco satisfeito', 'Insatisfeito'];
      oriCols = ['Respondente', 'Público', 'Ano', 'Item avaliado', 'Resposta'];
      eachCombo((p, a, i, n) => ['R' + String(n + 1).padStart(3, '0'), pn(p), a, ITENS[i % ITENS.length], RESP[Math.min(3, Math.floor(Math.pow(rnd('s' + n), 1.6) * 4))]]);
      keyHeads = ['Item avaliado', 'Ano']; keyRows = []; ITENS.forEach((it) => anosV.forEach((a) => keyRows.push([it, a])));
      const cnt = (r) => `COUNTIFS({R:4},{C:1},{R:3},{C:2},{R:5},"${r}")`;
      calc = [['Respostas', '=COUNTIFS({R:4},{C:1},{R:3},{C:2})'], ['% Satisfeitos', `=ROUND((${cnt('Muito satisfeito')}+${cnt('Satisfeito')})/{C:3}*100,1)`], ['% Insatisfeitos', `=ROUND((${cnt('Pouco satisfeito')}+${cnt('Insatisfeito')})/{C:3}*100,1)`]];
    } else {
      oriCols = ['INEP', 'Público', 'Ano', 'Respondentes', 'Esperados'];
      eachCombo((p, a, i, n) => { const esp = 30 + Math.floor(rnd('e' + n) * 300); return [inep(n), pn(p), a, Math.round(esp * (0.3 + rnd('p' + n) * 0.65)), esp]; });
      keyHeads = ['Público', 'Ano']; keyRows = []; pubL.forEach((p) => anosV.forEach((a) => keyRows.push([pn(p), a])));
      calc = [['Escolas', '=COUNTIFS({R:2},{C:1},{R:3},{C:2})'], ['Respondentes', '=SUMIFS({R:4},{R:2},{C:1},{R:3},{C:2})'], ['Esperados', '=SUMIFS({R:5},{R:2},{C:1},{R:3},{C:2})'], ['% de participação', '=ROUND({C:4}/{C:5}*100,1)']];
    }
    const N = oriRows.length;
    const rg1 = (n) => `'${ORI}'!R2C${n}:R${N + 1}C${n}`;
    const rga = (n) => `'${ORI}'!$${colA(n - 1)}$2:$${colA(n - 1)}$${N + 1}`;
    const fx = (t, ri) => ({
      f: t.replace(/\{R:(\d+)\}/g, (_, n) => rg1(+n)).replace(/\{C:(\d+)\}/g, (_, n) => 'RC' + n), // R1C1, como o SpreadsheetML pede
      a1: t.replace(/\{R:(\d+)\}/g, (_, n) => rga(+n)).replace(/\{C:(\d+)\}/g, (_, n) => colA(n - 1) + (ri + 2)), // para mostrar na prévia
    });
    return {
      origem: { name: ORI, cols: oriCols, rows: oriRows },
      calculo: { name: 'Cálculo', cols: keyHeads.concat(calc.map((c) => c[0])), rows: keyRows.map((kr, ri) => kr.concat(calc.map((c) => fx(c[1], ri)))) },
    };
  }

  /* ---------- "Sobre o relatório": uma estrutura só, usada no download, na prévia e no detalhe ---------- */
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtDT = (iso) => { const d = new Date(iso); return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  function about(s, meta) {
    meta = meta || {};
    const secs = [];
    const lab = (k) => pills(s, k).map((p) => p.label).join(', ');
    const base = escolasBase(s);
    const A = s.auditavel ? 'Relatório auditável' : 'Análise rápida';
    secs.push({ t: 'O pedido', rows: [['Relatório', title(s)], ['Pedido', sentenceText(s)]] });
    const f = [];
    f.push(['Onde', s.municipio ? 'Município de ' + s.municipio : lab('ufs')]);
    f.push(['Etapa', lab('etapa') || 'EM Integral']);
    f.push(['Quando', lab('anos')]);
    f.push(['De quem', lab('publicos')]);
    if (s.comparar && s.comparar.length) f.push(['Comparar com', lab('comparar')]);
    if (s.escolas) f.push(['Escolas', lab('escolas')]);
    f.push(['Implantação', implTexto(s) || 'Sem recorte por implantação']);
    if (s.foco) f.push(['No nível', lab('foco')]);
    if (s.agrupar) f.push(['Uma linha por', lab('agrupar')]);
    if ((s.abrir || []).length) f.push(['Aberto por', lab('abrir')]);
    if (s.filtro && s.filtro !== 'todas') f.push(['Só escolas', lab('filtro')]);
    if ((s.cruzar || []).length) f.push(['Cruzado com', lab('cruzar')]);
    f.push(['Entrega', lab('saida') || SAIDA['uma-aba']]);
    secs.push({ t: 'Filtros', rows: f.filter((x) => x[1]) });
    const snap = meta.bases;
    const bs = snap && snap.length ? snap : bases(s).map((b) => ({ id: b.id, nome: b.label, atualizada: (D.BASES.find((x) => x.id === b.id) || {}).atualizada }));
    secs.push({ t: 'Bases usadas neste relatório', rows: bs.map((b) => [b.nome, b.atualizada ? 'atualizada em ' + b.atualizada : 'sem data de atualização']) });
    const c = [];
    const pondera = (s.publicos || []).includes('ponderado');
    if (s.medida === 'nps') c.push(['NPS', 'NPS = % de promotores menos % de detratores. Promotores: notas 9 e 10. Neutros: notas 7 e 8. Detratores: 0 a 6. O resultado vai de menos 100 a 100.']);
    else if (s.medida === 'notas') {
      c.push(['Escala', 'Notas de 0 a 10.']);
      c.push(['Como o indicador é composto', 'O indicador geral reúne os 4 eixos. Cada eixo reúne seus componentes, e cada componente reúne os itens, cada um com o seu peso (Dicionário do instrumento).']);
      if (pondera) c.push(['Nota ponderada', 'Média dos públicos com os mesmos pesos do painel de resultados da PADI.']);
    } else if (s.medida === 'satisfacao') c.push(['Satisfação', 'Cada item tem 4 níveis. % Satisfeitos = muito satisfeito mais satisfeito. % Insatisfeitos = pouco satisfeito mais insatisfeito. Tudo sobre o total de respostas do item.']);
    else if (s.medida === 'alternativas') c.push(['Alternativas', '% que marcou = pessoas que marcaram a alternativa, divididas pelo total de respondentes da pergunta.']);
    else if (s.medida === 'participacao') c.push(['Participação', '% de participação = respondentes divididos pelos esperados. A coluna “Escola contabilizada” diz se a escola entrou na conta do resultado.']);
    if ((s.comparar || []).some((x) => x === 'anos' || x === 'anterior')) c.push(['Variação entre anos', 'Valor do ano mais novo menos o valor do ano mais antigo.']);
    if ((s.comparar || []).includes('estado')) c.push(['Diferença para o estado', 'Valor da escola menos a média do estado no ano, calculada com todas as escolas da rede.']);
    if ((s.comparar || []).includes('brasil')) c.push(['Diferença para o Brasil', 'Valor da escola menos a média Brasil no ano.']);
    secs.push({ t: 'Como o cálculo é feito', rows: c });
    // Contagens fictícias, coerentes com a prévia (mesmas proporções dos pontos de atenção)
    const inc = [];
    inc.push(['Escolas consideradas', `${nf0.format(base)} escolas${normImpl(s.implantacao).length ? ' (já com o recorte de implantação)' : ''}`]);
    if (s.escolas === 'mesmas') { const k = Math.round(base * 0.92); inc.push(['Escolas que entram', `Só as que responderam em todos os anos: ${nf0.format(k)} de ${nf0.format(base)}. Ficam de fora ${nf0.format(base - k)}.`]); }
    if (s.escolas === 'todas') inc.push(['Escolas que entram', `Todas as de cada ano. O grupo muda de um ano para o outro (cerca de ${nf0.format(Math.round(base * 0.08))} a menos no ano anterior).`]);
    if (s.agrupar === 'escola' && s.medida !== 'participacao') inc.push(['Escolas com menos de 30% de respondentes', `Marcadas, não excluídas (cerca de ${nf0.format(Math.round(base * 0.15))}). Mínimo a confirmar com o time de dados.`]);
    if (s.medida === 'participacao' && s.agrupar === 'escola') inc.push(['Escolas fora da conta do resultado', `Marcadas como “Não” em “Escola contabilizada” (cerca de ${nf0.format(Math.round(base * 0.1))}).`]);
    inc.push(['Escolas rurais e urbanas', 'Incluídas.']);
    if (s.medida !== 'participacao') inc.push(['Respostas em branco', 'Fora da média.']);
    inc.push(['Respostas fora do período pedido', 'Fora.']);
    if ((s.anos || []).includes(2023)) inc.push(['Ciclo 2023', 'Usou outra versão do instrumento: entra só nos itens que não mudaram.']);
    if (normImpl(s.implantacao).length) inc.push(['Recorte de implantação', `${implTexto(s)}. Ano de implantação conforme o cadastro de escolas.`]);
    if (s.filtro === 'criticas' || s.filtro === 'referencia') inc.push(['Filtro de escolas', `${FILTRO[s.filtro]}: ficam cerca de ${nf0.format(Math.round(base * 0.46))} escolas. A média do estado usa todas as escolas da rede, antes do filtro.`]);
    if (s.filtro === 'nps-negativo') inc.push(['Filtro de escolas', `Com NPS negativo: ficam cerca de ${nf0.format(Math.round(base * 0.12))} escolas.`]);
    if ((s.cruzar || []).includes('ideb')) inc.push(['IDEB e SAEB', 'O mais recente é o de 2023. Escolas sem IDEB ficam com a célula vazia.']);
    secs.push({ t: 'O que entrou e o que ficou de fora', rows: inc });
    const rows = meta.linhas || columns(s).rows;
    secs.push({ t: 'Sobre este arquivo', rows: [
      ['Gerado em', meta.geradoEm ? fmtDT(meta.geradoEm) : 'registrado quando o relatório for processado'],
      ['Versão', 'V' + (meta.versao || 1)],
      ['Tipo', s.auditavel ? `${A}: tem as abas “Dados de origem” e “Cálculo”, com fórmulas do Excel que recalculam.` : `${A}: planilha com os dados e esta aba.`],
      ['Linhas', `cerca de ${nf0.format(rows)}`],
      ['Aviso', 'Protótipo: os dados são fictícios e o arquivo traz só uma amostra de linhas.'],
    ] });
    return secs;
  }
  /* Lista plana para tabela: { sec } para o título da seção, [rótulo, valor] para cada par */
  const aboutRows = (secs) => secs.reduce((o, x) => o.concat([{ sec: x.t }], x.rows), []);

  /* Valores fictícios para a prévia e para o arquivo baixado */
  const PERGUNTAS = ['O tutor acompanha seu projeto de vida', 'Você participa da escolha das eletivas', 'A escola ajuda você a planejar o futuro', 'Há tempo para estudo orientado'];
  const ALTS = ['Concordo totalmente', 'Concordo', 'Discordo', 'Discordo totalmente'];
  const ITENS = ['Carga de trabalho', 'Recursos pedagógicos', 'Atuação da gestão escolar', 'Envolvimento dos estudantes'];
  function cell(h, i, s, seed) {
    const r = D.hash(h + '|' + i + '|' + seed);
    const uf = (s.ufs || ['SP'])[i % Math.max(1, (s.ufs || []).length)] || 'SP';
    if (h === 'INEP') return String(35000000 + Math.floor(D.hash('inep' + i + seed) * 899999));
    if (h === 'Escola') return 'Escola Integral Exemplo ' + String(i + 1).padStart(2, '0');
    if (h === 'UF') return uf;
    if (h === 'Município') return s.municipio || D.UFS[uf].munis[i % D.UFS[uf].munis.length];
    if (h === 'Regional') return 'Regional ' + (1 + Math.floor(r * D.UFS[uf].regionais));
    if (h === 'Nº de escolas') return String(8 + Math.floor(r * 40));
    if (h === 'Jornada') return r > 0.5 ? '9h' : '7h';
    if (h === 'Oferta') return r > 0.6 ? 'Técnica' : 'Propedêutica';
    if (h === 'Ano de implantação') { const ia = implAnosDe(s); const pool = ia.length ? ia : D.IMPL_ANOS; return String(pool[Math.floor(r * pool.length)]); }
    if (h === 'INSE') return 'Nível ' + (2 + Math.floor(r * 4));
    if (h === 'Pergunta') { const pp = focoPerguntas(s.foco); return (pp.length ? pp : PERGUNTAS)[i % (pp.length || PERGUNTAS.length)]; }
    if (h === 'Alternativa') return ALTS[i % ALTS.length];
    if (h === 'Item avaliado') return ITENS[i % ITENS.length];
    if (h === 'Eixo') return D.EIXO_DE[D.COMPONENTES[i % D.COMPONENTES.length]];
    if (h === 'Componente') return D.COMPONENTES[i % D.COMPONENTES.length];
    if (/^Abaixo do mínimo/.test(h)) return r > 0.85 ? 'Sim' : 'Não';
    if (/^Escola contabilizada/.test(h)) return r > 0.1 ? 'Sim' : 'Não';
    if (/^Tendência/.test(h)) return r > 0.6 ? '▲ alta' : r > 0.3 ? '▼ queda' : '● estável';
    if (/^Variação|^Diferença/.test(h)) { const v = (r * 2 - 1) * (/NPS/.test(h) || s.medida === 'nps' ? 18 : 1.4); return (v > 0 ? '+' : v < 0 ? '−' : '') + nf1.format(Math.abs(v)); }
    if (/^NPS/.test(h)) return String(Math.round(-15 + r * 85));
    if (/^N |^N que|^Respondentes|^Esperados/.test(h)) return nf0.format(20 + Math.floor(r * 380));
    if (/^%/.test(h)) return nf1.format(5 + r * 80) + '%';
    if (/^IDEB|^Meta IDEB/.test(h)) return nf1.format(3.4 + r * 2.4);
    if (/^SAEB/.test(h)) return nf1.format(250 + r * 60);
    return nf1.format(4.2 + r * 4.6);
  }
  function sampleRows(s, sheet, n, seed) {
    if (sheet.meta || sheet.origem || sheet.calculo) return [];
    const rows = [];
    for (let i = 0; i < n; i++) rows.push(sheet.cols.map((h) => cell(h, i, s, seed || '')));
    return rows;
  }

  /* ---------- Pontos de atenção (o que o pedido decide sem dizer) ---------- */
  function checks(s) {
    const out = [];
    const base = escolasBase(s);
    if (s.escolas === 'mesmas') { const k = Math.round(base * 0.92); out.push({ k: 'info', slot: 'escolas', t: `Entram ${nf0.format(k)} de ${nf0.format(base)} escolas: as que responderam em todos os anos escolhidos.` }); }
    if (s.escolas === 'todas') out.push({ k: 'aviso', slot: 'escolas', t: `O grupo de escolas muda de um ano para o outro (cerca de ${nf0.format(Math.round(base * 0.08))} a menos no ano anterior). Parte da variação pode vir dessa troca.` });
    if ((s.anos || []).includes(2023)) out.push({ k: 'aviso', slot: 'anos', t: '2023 usou outra versão do instrumento. A série comparável começa em 2024; 2023 entra só nos itens que não mudaram. Regra a confirmar com o time de dados.' });
    if (s.medida === 'nps' && (s.publicos || []).includes('estudantes')) out.push({ k: 'info', slot: 'publicos', t: 'O NPS dos estudantes vem com as contagens brutas de promotores, neutros e detratores, para conferir a conta.' });
    if (s.agrupar === 'escola' && s.medida !== 'participacao') out.push({ k: 'info', slot: 'agrupar', t: 'Escolas com menos de 30% de respondentes vêm marcadas, não excluídas. Mínimo a confirmar com o time de dados.' });
    if ((s.cruzar || []).includes('ideb')) out.push({ k: 'aviso', slot: 'cruzar', t: 'O IDEB mais recente é o de 2023. Ele aparece ao lado de todos os anos da PADI do pedido.' });
    if (s.filtro === 'criticas' || s.filtro === 'referencia') out.push({ k: 'info', slot: 'filtro', t: `A média do estado é calculada com todas as escolas da rede no ano, antes do filtro.` });
    if (s.medida === 'alternativas' && (!s.foco || normFoco(s.foco).nivel === 'todas')) out.push({ k: 'aviso', slot: 'foco', t: 'Todas as perguntas geram uma base longa (cerca de 500 itens por escola). Pode passar do limite de linhas do Excel.' });
    if ((s.publicos || []).includes('ponderado')) out.push({ k: 'info', slot: 'publicos', t: 'Nota ponderada entre públicos, com a mesma regra do painel de resultados.' });
    if (normImpl(s.implantacao).length) {
      const e = escolasBase(s);
      out.push({ k: e < 30 ? 'aviso' : 'info', slot: 'implantacao', t: e < 30 ? `O recorte de implantação deixa só cerca de ${nf0.format(e)} escolas. Com poucas escolas, médias e comparações oscilam.` : `O recorte de implantação (${implTexto(s)}) deixa cerca de ${nf0.format(e)} escolas. Ano de implantação conforme o cadastro de escolas; regra de "em implantação" a confirmar com o time técnico.` });
    }
    const rows = columns(s).rows;
    if (rows > 1048576) out.push({ k: 'aviso', slot: 'agrupar', t: 'Passa de 1 milhão de linhas, o limite do Excel. Sugestão: escolher um componente ou consolidar por regional.' });
    return out;
  }

  /* ---------- Consulta ilustrativa para o time de dados ---------- */
  function sql(s) {
    if (!s.medida) return '-- A consulta aparece quando o pedido tiver o que medir.';
    const b = D.BASES.find((x) => x.id === MEDIDAS[s.medida].base);
    const sel = s.agrupar === 'escola' ? 'e.inep, e.nome_escola, e.municipio, e.regional' : s.agrupar === 'regional' ? 'e.uf, e.regional, COUNT(DISTINCT e.inep) AS n_escolas' : 'e.uf, COUNT(DISTINCT e.inep) AS n_escolas';
    const ab = (s.abrir || []).map((a) => 'e.' + { jornada: 'jornada', oferta: 'tipo_oferta', implantacao: 'ano_implantacao', inse: 'nivel_inse' }[a]);
    const val = { nps: 'f.publico, f.ano, f.nps, f.pct_promotores, f.pct_detratores, f.n_respondentes', notas: 'f.ano, f.eixo, f.componente, f.nota', alternativas: 'f.publico, f.ano, f.questao, f.alternativa, f.pct_total_questao, f.n', satisfacao: 'f.publico, f.ano, f.item, f.pct_nivel', participacao: 'f.publico, f.ano, f.respondentes, f.esperados, f.fl_contabilizado' }[s.medida];
    const w = [];
    if (s.municipio) w.push(`e.municipio = '${s.municipio}'`);
    else if ((s.ufs || []).length) w.push(`e.uf IN (${s.ufs.map((u) => `'${u}'`).join(', ')})`);
    if ((s.anos || []).length) w.push(`f.ano IN (${((s.comparar || []).includes('anterior') ? [Math.max(...s.anos) - 1] : []).concat(s.anos).join(', ')})`);
    if (s.etapa && s.etapa !== 'Todas') w.push(`f.etapa = '${s.etapa}'`);
    if ((s.publicos || []).length && s.publicos[0] !== 'ponderado' && s.medida !== 'notas') w.push(`f.publico IN (${s.publicos.map((p) => `'${D.PUBLICOS[p]}'`).join(', ')})`);
    const F = normFoco(s.foco);
    if (F && ['eixo', 'componente', 'item', 'pergunta'].includes(F.nivel)) {
      w.push(`f.eixo = '${F.eixo}'`);
      if (F.componente) w.push(`f.componente = '${F.componente}'`);
      if (F.item) w.push(`f.item = '${F.item}'`);
      if (F.pergunta) w.push(`f.pergunta = '${F.pergunta.replace(/'/g, "''")}'`);
    }
    const ia = normImpl(s.implantacao);
    if (ia.includes('em')) w.push(`e.ano_implantacao >= ${D.EM_IMPLANTACAO_DESDE}  -- escola em implantação`);
    else if (ia.includes('fora')) w.push(`e.ano_implantacao < ${D.EM_IMPLANTACAO_DESDE}`);
    else if (ia.length) w.push(`e.ano_implantacao IN (${ia.join(', ')})`);
    if (s.escolas === 'mesmas') w.push('f.inep IN (SELECT inep FROM respostas GROUP BY inep\n         HAVING COUNT(DISTINCT ano) = ' + ((s.comparar || []).includes('anterior') ? s.anos.length + 1 : s.anos.length) + ')');
    let q = `SELECT ${sel}${ab.length ? ',\n       ' + ab.join(', ') : ''},\n       ${val}`;
    if ((s.cruzar || []).includes('ideb')) q += ',\n       i.ideb, i.meta_ideb, i.saeb_lp, i.saeb_mt';
    q += `\nFROM ${b.tabela} f\nJOIN padi_prd.sch_silver.dim_escolas e ON e.inep = f.inep`;
    if ((s.cruzar || []).includes('ideb')) q += `\nLEFT JOIN padi_prd.sch_gold.ext_ideb_escolas i ON i.inep = e.inep AND i.ano = 2023`;
    if (w.length) q += `\nWHERE ${w.join('\n  AND ')}`;
    if (s.agrupar !== 'escola') q += `\nGROUP BY ${s.agrupar === 'regional' ? 'e.uf, e.regional' : 'e.uf'}${ab.length ? ', ' + ab.join(', ') : ''}`;
    if (s.filtro === 'criticas') q += `\nHAVING nota < media_estado`;
    if (s.filtro === 'nps-negativo') q += `\nHAVING nps < 0`;
    return q + ';';
  }

  const complete = (s) => questions(s).length === 0;

  window.ENGINE = { SLOTS, SLOT, MEDIDAS, empty, normalize, parse, questions, answer, noteFor, normFoco, focoNivel, focoKey, focoLabel, focoNome, focoCaminho, normImpl, setValue, applyDefaults, pills, optsOf, visible, has,
    sentence, sentenceText, title, bases, columns, sampleRows, checks, sql, complete, clone, nf0, nf1, joinE, norm, about, aboutRows, audit, fmtDT };
})();
