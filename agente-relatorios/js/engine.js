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
    nps: { label: 'NPS', desc: 'Quanto recomendam a escola: % de promotores menos % de detratores', base: 'nps' },
    notas: { label: 'Notas da PADI', desc: 'Indicador geral, eixos ou componentes, de 0 a 10', base: 'notas' },
    alternativas: { label: 'Respostas por alternativa', desc: 'Quantos marcaram cada opção de cada pergunta', base: 'alternativas' },
    satisfacao: { label: 'Satisfação por item', desc: 'Professores e equipe gestora, em 4 níveis', base: 'satisfacao' },
    participacao: { label: 'Participação', desc: 'Respondentes, esperados e % de participação', base: 'participacao' },
  };
  const ABRIR = { jornada: 'Jornada 7h e 9h', oferta: 'Tipo de oferta', implantacao: 'Ano de implantação', inse: 'INSE' };
  const AGRUPAR = { escola: 'Escola', regional: 'Regional', estado: 'Estado' };
  const SAIDA = { 'uma-aba': 'Excel, uma aba', 'aba-publico': 'Excel, uma aba por público', 'aba-ano': 'Excel, uma aba por ano' };
  const FILTRO = { todas: 'Todas', criticas: 'Abaixo da média do estado', referencia: 'Acima da média do estado', 'nps-negativo': 'Com NPS negativo' };
  const CRUZAR = { ideb: 'IDEB e SAEB 2023', avaliacoes: 'Avaliações estaduais', sonho: 'Projetos do Sonho Grande' };
  const EXCLUSIVOS = ['nenhuma', 'ponderado'];

  /* ---------- Os blocos: um campo por cláusula do pedido ---------- */
  const SLOTS = [
    { key: 'medida', kw: 'Medir', fam: 'oque', req: true,
      q: 'O que você quer medir?', opts: () => Object.entries(MEDIDAS).map(([v, m]) => ({ v, label: m.label, desc: m.desc })) },
    { key: 'foco', kw: 'No nível', fam: 'oque', req: true, show: (s) => ['notas', 'alternativas'].includes(s.medida),
      q: (s) => (s.medida === 'notas' ? 'Em que nível de nota?' : 'De quais perguntas?'),
      opts: (s) => (s.medida === 'notas'
        ? [{ v: 'geral', label: 'Indicador geral e eixos', desc: 'Uma nota geral e uma por eixo' }, { v: 'componentes', label: 'Todos os componentes', desc: 'Os componentes dos 4 eixos' }]
        : [{ v: 'todas', label: 'Todas as perguntas', desc: 'Cerca de 500 itens, base longa' }])
        .concat(D.COMPONENTES.slice(0, 6).map((c) => ({ v: c, label: c, desc: s.medida === 'notas' ? 'Só este componente' : 'Só as perguntas deste componente' }))) },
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

  function empty() {
    return { medida: null, foco: null, publicos: [], ufs: [], municipio: null, etapa: null, anos: [], comparar: [], escolas: null,
      agrupar: null, abrir: [], filtro: null, cruzar: [], saida: null, _amb: [], _assumed: [] };
  }

  /* Limpa campos que deixaram de fazer sentido depois de uma mudança */
  function normalize(s) {
    s._amb = s._amb || []; s._assumed = s._assumed || [];
    s.anos = (s.anos || []).map(Number).sort();
    if (!['notas', 'alternativas'].includes(s.medida)) s.foco = null;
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
  function findFoco(t) {
    for (const c of D.COMPONENTES) if (t.includes(' ' + norm(c).trim() + ' ') || t.includes(norm(c).trim())) return c;
    if (/indicador geral|\beixos?\b/.test(t)) return 'geral';
    if (/todos os componentes|por componente/.test(t)) return 'componentes';
    return null;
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
    const setOne = (k, v) => { if (s[k] !== v) { s[k] = v; mark(k); } else mark(k); };

    // O que medir (e o caso ambíguo "detratoras em <componente>")
    const foco = findFoco(t);
    const detrator = /detrator/.test(t);
    const focoComp = foco && !['geral', 'componentes'].includes(foco) ? foco : null;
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
    if (foco && ['notas', 'alternativas'].includes(s.medida) && !(detrator && focoComp)) setOne('foco', foco);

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
    const range = t.match(/\b(202[3-5])\s*(a|ate|-)\s*(202[3-5])\b/);
    if (range) for (let a = +range[1]; a <= +range[3]; a++) anos.push(a);
    else anos = (t.match(/\b202[3-5]\b/g) || []).map(Number);
    if (!anos.length && /serie historica|historico|evolucao|ao longo dos anos/.test(t)) anos = D.ANOS.slice();
    if (!anos.length && /ultimo ciclo|ciclo mais recente|ultimo ano|mais recente/.test(t)) anos = [2025];
    if (/\b2026\b/.test(t)) notes.push('O ciclo 2026 ainda não foi aplicado. O mais recente disponível é 2025.');
    if (/\b20(1\d|2[0-2])\b/.test(t) && !/ideb|saeb/.test(t)) notes.push('A PADI nas bases começa em 2023. Anos anteriores não estão disponíveis.');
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
    if (/implantacao|implementacao/.test(t)) ab.push('implantacao');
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

    normalize(s);
    return { spec: s, changed: [...changed], notes };
  }

  /* ---------- Dúvidas que o agente ainda precisa tirar ---------- */
  function questions(s) {
    const out = [];
    if (s._amb.includes('detrator')) {
      const c = s._ambFoco || 'o componente';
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

  function answer(s0, q, vals) {
    const s = clone(s0);
    if (q.amb === 'detrator') {
      s._amb = s._amb.filter((a) => a !== 'detrator');
      const c = s._ambFoco; delete s._ambFoco;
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
    return setValue(s, q.slot, SLOT[q.slot].multi ? vals : vals[0]);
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
    if (k === 'foco') return v ? [{ v, label: v === 'geral' ? 'Indicador geral e eixos' : v === 'componentes' ? 'Todos os componentes' : v === 'todas' ? 'Todas as perguntas' : v }] : [];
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
    const out = []; const P = (t) => out.push({ t }); const T = (slot, t, pend) => out.push({ slot, t, pend });
    const anos = s.anos || [];
    const anosTxt = anos.length === 3 ? '2023 a 2025' : joinE(anos.map(String));
    if (!s.medida) T('medida', 'o que medir?', true);
    else if (s.medida === 'nps') T('medida', 'O NPS');
    else if (s.medida === 'notas') {
      if (!s.foco) T('medida', 'As notas da PADI');
      else T('medida', s.foco === 'geral' ? 'O indicador geral e as notas dos 4 eixos' : s.foco === 'componentes' ? 'As notas de todos os componentes' : 'A nota de ' + s.foco);
    } else if (s.medida === 'alternativas') T('medida', 'As respostas por alternativa' + (s.foco && s.foco !== 'todas' ? ' das perguntas de ' + s.foco : s.foco === 'todas' ? ' de todas as perguntas' : ''));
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
    if (s.filtro && s.filtro !== 'todas') { P(', só escolas '); T('filtro', FILTRO[s.filtro].toLowerCase()); }
    if ((s.cruzar || []).length) { P(', cruzado com '); T('cruzar', joinE(s.cruzar.map((x) => CRUZAR[x]))); }
    P('. Entrega em '); T('saida', (SAIDA[s.saida || 'uma-aba']).replace('Excel, ', 'Excel com ')); P('.');
    return out;
  }
  const sentenceText = (s) => sentence(s).map((p) => p.t).join('');

  function title(s) {
    const med = s.medida === 'nps' ? 'NPS' : s.medida === 'notas' ? (s.foco === 'geral' ? 'Indicador geral' : s.foco === 'componentes' ? 'Componentes' : (s.foco || 'Notas'))
      : s.medida === 'alternativas' ? 'Alternativas' + (s.foco && s.foco !== 'todas' ? ' de ' + s.foco : '') : s.medida === 'satisfacao' ? 'Satisfação' : 'Participação';
    const extra = (s.cruzar || []).includes('ideb') ? ' x IDEB' : s.filtro && s.filtro !== 'todas' ? (s.filtro === 'referencia' ? ', escolas referência' : ', escolas críticas') : '';
    const onde = s.municipio ? 'Capital SP' : (s.ufs || []).length > 3 ? s.ufs.length + ' redes' : (s.ufs || []).join(', ');
    const a = s.anos || [];
    const quando = a.length === 3 ? '2023 a 2025' : a.length === 2 ? a.join(' x ') : a.join('');
    return `${med}${extra} · ${onde} · ${quando}`;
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
    if (s.municipio) return D.ESCOLAS_CAPITAL_SP;
    return (s.ufs || []).reduce((n, u) => n + D.UFS[u].escolas, 0);
  }
  function columns(s) {
    const anos = s.anos && s.anos.length ? s.anos : [2025];
    const key = s.agrupar === 'regional' ? ['UF', 'Regional', 'Nº de escolas'] : s.agrupar === 'estado' ? ['UF', 'Nº de escolas'] : ['INEP', 'Escola', 'Município', 'Regional'];
    if (s.agrupar === 'escola' && (s.ufs || []).length > 1) key.splice(2, 0, 'UF');
    (s.abrir || []).forEach((a) => key.push({ jornada: 'Jornada', oferta: 'Oferta', implantacao: 'Ano de implantação', inse: 'INSE' }[a]));
    if (s.medida === 'alternativas') key.push('Pergunta', 'Alternativa');
    if (s.medida === 'satisfacao') key.push('Item avaliado');
    if (s.medida === 'notas' && s.foco === 'componentes') key.push('Eixo', 'Componente');
    const pubs = (s.publicos || []).length ? s.publicos : ['ponderado'];
    const medidaCols = (ano) => {
      if (s.medida === 'nps') return [`NPS ${ano}`, `% Promotores ${ano}`, `% Detratores ${ano}`, `N ${ano}`];
      if (s.medida === 'notas') return s.foco === 'geral' ? ['Indicador geral', ...D.EIXOS].map((x) => `${x} ${ano}`) : [`${s.foco && s.foco !== 'componentes' ? s.foco : 'Nota'} ${ano}`];
      if (s.medida === 'alternativas') return [`% que marcou ${ano}`, `N que marcou ${ano}`];
      if (s.medida === 'satisfacao') return [`% Satisfeitos ${ano}`, `% Insatisfeitos ${ano}`];
      if (s.medida === 'participacao') return [`Respondentes ${ano}`, `Esperados ${ano}`, `% participação ${ano}`];
      return [`Valor ${ano}`];
    };
    const compCols = () => {
      const c = s.comparar || [], out = [];
      const prim = s.medida === 'nps' ? 'NPS' : s.medida === 'participacao' ? '% participação' : s.medida === 'alternativas' ? '% que marcou' : s.medida === 'satisfacao' ? '% Satisfeitos' : (s.foco === 'geral' ? 'Indicador geral' : 'Nota');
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
    sheets.push({ name: 'Sobre o relatório', meta: true, cols: ['Campo', 'Valor'] });

    // Linhas estimadas
    let rows = s.agrupar === 'regional' ? (s.ufs || []).reduce((n, u) => n + D.UFS[u].regionais, 0) : s.agrupar === 'estado' ? (s.ufs || []).length : escolasBase(s);
    if (s.agrupar === 'regional' && s.municipio) rows = 4;
    if (s.escolas === 'mesmas' && s.agrupar === 'escola') rows = Math.round(rows * 0.92);
    if (s.filtro === 'criticas' || s.filtro === 'referencia') rows = Math.round(rows * 0.46);
    if (s.filtro === 'nps-negativo') rows = Math.round(rows * 0.12);
    if (s.agrupar !== 'escola') (s.abrir || []).forEach((a) => { rows *= { jornada: 2, oferta: 3, implantacao: 9, inse: 5 }[a]; });
    if (s.medida === 'alternativas') rows *= (s.foco && s.foco !== 'todas' ? 56 : 2000);
    if (s.medida === 'satisfacao') rows *= 10;
    if (s.medida === 'notas' && s.foco === 'componentes') rows *= 24;
    return { sheets, rows: Math.max(1, rows) };
  }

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
    if (h === 'Ano de implantação') return String(2017 + Math.floor(r * 7));
    if (h === 'INSE') return 'Nível ' + (2 + Math.floor(r * 4));
    if (h === 'Pergunta') return PERGUNTAS[i % PERGUNTAS.length];
    if (h === 'Alternativa') return ALTS[i % ALTS.length];
    if (h === 'Item avaliado') return ITENS[i % ITENS.length];
    if (h === 'Eixo') return D.EIXOS[1];
    if (h === 'Componente') return D.COMPONENTES[i % 6];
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
    if (sheet.meta) return [];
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
    if (s.medida === 'alternativas' && (!s.foco || s.foco === 'todas')) out.push({ k: 'aviso', slot: 'foco', t: 'Todas as perguntas geram uma base longa (cerca de 500 itens por escola). Pode passar do limite de linhas do Excel.' });
    if ((s.publicos || []).includes('ponderado')) out.push({ k: 'info', slot: 'publicos', t: 'Nota ponderada entre públicos, com a mesma regra do painel de resultados.' });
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
    const val = { nps: 'f.publico, f.ano, f.nps, f.pct_promotores, f.pct_detratores, f.n_respondentes', notas: 'f.ano, f.componente, f.nota', alternativas: 'f.publico, f.ano, f.questao, f.alternativa, f.pct_total_questao, f.n', satisfacao: 'f.publico, f.ano, f.item, f.pct_nivel', participacao: 'f.publico, f.ano, f.respondentes, f.esperados, f.fl_contabilizado' }[s.medida];
    const w = [];
    if (s.municipio) w.push(`e.municipio = '${s.municipio}'`);
    else if ((s.ufs || []).length) w.push(`e.uf IN (${s.ufs.map((u) => `'${u}'`).join(', ')})`);
    if ((s.anos || []).length) w.push(`f.ano IN (${((s.comparar || []).includes('anterior') ? [Math.max(...s.anos) - 1] : []).concat(s.anos).join(', ')})`);
    if (s.etapa && s.etapa !== 'Todas') w.push(`f.etapa = '${s.etapa}'`);
    if ((s.publicos || []).length && s.publicos[0] !== 'ponderado' && s.medida !== 'notas') w.push(`f.publico IN (${s.publicos.map((p) => `'${D.PUBLICOS[p]}'`).join(', ')})`);
    if (s.foco && !['geral', 'componentes', 'todas'].includes(s.foco)) w.push(`f.componente = '${s.foco}'`);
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

  window.ENGINE = { SLOTS, SLOT, MEDIDAS, empty, normalize, parse, questions, answer, setValue, applyDefaults, pills, optsOf, visible, has,
    sentence, sentenceText, title, bases, columns, sampleRows, checks, sql, complete, clone, nf0, nf1, joinE, norm };
})();
