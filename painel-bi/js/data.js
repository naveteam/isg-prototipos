/* Dados fictícios do protótipo. Nada aqui vem do lake: os números são gerados de forma
   determinística a partir dos filtros, para que a mesma seleção mostre sempre o mesmo resultado.
   Nomes de eixos e componentes são os reais do instrumento (01-contexto/painel-bi-padi.md). */
(function () {
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 10000) / 10000; // 0..1
  }
  const r = (s) => hash(s) * 2 - 1; // -1..1
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round1 = (v) => Math.round(v * 10) / 10;

  const EIXOS = [
    { id: 'cond', nome: 'Condição de Operação', icon: 'tool-box',
      mede: 'Se a escola tem o que precisa para funcionar em tempo integral: recursos, equipe, alimentação, infraestrutura e insumos.',
      componentes: ['Recursos Financeiros', 'Tempo na Escola', 'Quadro da Equipe Escolar', 'Alimentação Escolar', 'Infraestrutura', 'Oferta de Insumos'] },
    { id: 'exec', nome: 'Execução do Modelo', icon: 'roadmap',
      mede: 'Se as práticas do modelo de ensino integral acontecem na escola, como tutoria, eletivas e projeto de vida.',
      componentes: ['Insumos Pedagógicos', 'Tutoria', 'Formação Continuada', 'Planejamento Pedagógico', 'Recomposição', 'Estudo Orientado', 'Eletivas', 'Projeto de Vida', 'Acolhimento', 'Aprendizado na Prática', 'Protagonismo'] },
    { id: 'gest', nome: 'Gestão Escolar', icon: 'dashboard',
      mede: 'Se a gestão acompanha frequência, plano de ação, matrículas e a rotina de sala de aula.',
      componentes: ['Frequência e Evasão', 'Plano de Ação', 'Matrícula', 'Rotina de Sala de Aula'] },
    { id: 'perc', nome: 'Percepção da Escola', icon: 'user--feedback',
      mede: 'Como estudantes, professores e gestores percebem a escola: satisfação, inclusão, saúde mental e comunidade.',
      componentes: ['Satisfação', 'Diversidade e Inclusão', 'Saúde Mental e Comunidade Escolar'] },
  ];

  // Geografia fictícia: regionais e municípios reais; escolas com nome genérico de exemplo.
  const GEO = {
    MT: { nome: 'Mato Grosso', regionais: {
      'Cuiabá': ['Cuiabá', 'Chapada dos Guimarães'],
      'Várzea Grande': ['Várzea Grande', 'Poconé'],
      'Rondonópolis': ['Rondonópolis', 'Primavera do Leste'],
      'Sinop': ['Sinop', 'Sorriso', 'Lucas do Rio Verde'],
      'Cáceres': ['Cáceres', 'Mirassol d\'Oeste'],
      'Barra do Garças': ['Barra do Garças', 'Água Boa'],
    } },
    ES: { nome: 'Espírito Santo', regionais: {
      'Carapina': ['Serra', 'Vitória'],
      'Vila Velha': ['Vila Velha', 'Guarapari'],
      'Linhares': ['Linhares', 'Aracruz'],
    } },
    PB: { nome: 'Paraíba', regionais: {
      '1ª GRE João Pessoa': ['João Pessoa', 'Cabedelo'],
      '3ª GRE Campina Grande': ['Campina Grande', 'Queimadas'],
    } },
    PI: { nome: 'Piauí', regionais: {
      '4ª GRE Teresina': ['Teresina', 'Altos'],
      '9ª GRE Picos': ['Picos', 'Oeiras'],
    } },
  };

  // Escolas: 2 a 4 por município, INEP fictício de 8 dígitos.
  const ESCOLAS = [];
  let seq = 1;
  Object.entries(GEO).forEach(([uf, est]) => {
    Object.entries(est.regionais).forEach(([reg, muns]) => {
      muns.forEach((mun) => {
        const n = 2 + Math.floor(hash(uf + mun) * 3);
        for (let i = 0; i < n; i++) {
          const num = String(seq).padStart(2, '0');
          ESCOLAS.push({
            inep: String(51000000 + Math.floor(hash('inep' + seq) * 899999)),
            nome: 'Escola Integral Exemplo ' + num,
            uf, regional: reg, municipio: mun,
            carga: hash('ch' + seq) > .5 ? '9h' : '7h',
            implantacao: 2017 + Math.floor(hash('imp' + seq) * 7),
            modalidade: hash('mod' + seq) > .6 ? 'Técnica' : 'Propedêutica',
          });
          seq++;
        }
      });
    });
  });

  const ETAPAS = ['EF2 Integral', 'EM Integral', 'EM em transição'];
  /* A série comparável começa em 2024: não há dado de 2023 que se compare com os anos seguintes */
  const ANOS = [2024, 2025];

  const BASE = {}; // nota "verdadeira" de cada componente, antes do recorte
  const BRASIL = {};
  EIXOS.forEach((e) => e.componentes.forEach((c) => {
    BASE[c] = 5.4 + hash('base' + c) * 3.4;
    BRASIL[c] = round1(clamp(BASE[c] + r('br' + c) * .45 + .1, 0, 10));
  }));

  /* Filtros de seleção múltipla chegam como listas; lista vazia = todos */
  const L = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const k = (v) => (L(v).length ? L(v).slice().sort().join('+') : '*');
  function scopeKey(f) {
    return [f.etapa, k(f.uf), k(f.regional), k(f.municipio), k(f.escola), k(f.modalidade), k(f.carga), k(f.implantacao)].join('|');
  }

  function compScore(c, f, ano) {
    const key = scopeKey(f);
    // Quanto menor o recorte, mais a nota se afasta da média; vários itens juntos se aproximam dela
    const n = (v) => L(v).length;
    const depth = n(f.escola) === 1 ? 1.2 : n(f.escola) ? .7 : n(f.municipio) ? .8 / Math.sqrt(n(f.municipio))
      : n(f.regional) ? .55 / Math.sqrt(n(f.regional)) : n(f.uf) === 1 ? .35 : n(f.uf) ? .25 : .15;
    const trend = (ano - 2025) * (.04 + hash('tr' + c + key) * .14); // anos anteriores levemente mais baixos
    const efeitoEscola = n(f.escola) === 1 ? r('ef' + L(f.escola)[0]) * 1.5 : 0; // escolas diferem entre si de verdade
    const v = BASE[c] + efeitoEscola + r('sc' + c + key) * depth + r('et' + c + f.etapa) * .35 + trend + r('yr' + c + key + ano) * .45;
    return round1(clamp(v, 0, 10));
  }
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

  // Escolas dentro do recorte
  function escolasDoRecorte(f) {
    const ok = (list, v) => !L(list).length || L(list).includes(v);
    return ESCOLAS.filter((s) => ok(f.uf, s.uf) && ok(f.regional, s.regional) && ok(f.municipio, s.municipio)
      && ok(f.escola, s.inep) && ok(f.carga, s.carga) && ok(f.modalidade, s.modalidade)
      && ok(f.implantacao, String(s.implantacao)));
  }

  function compute(f) {
    const ano = Number(f.ano);
    const temAnterior = ano > ANOS[0];
    const comps = [];
    const eixos = EIXOS.map((e) => {
      const cs = e.componentes.map((c) => {
        const nota = compScore(c, f, ano);
        const ant = temAnterior ? compScore(c, f, ano - 1) : null;
        const o = { nome: c, eixo: e.nome, eixoId: e.id, nota, ant, brasil: BRASIL[c] };
        comps.push(o);
        return o;
      });
      const nota = round1(mean(cs.map((x) => x.nota)));
      const ant = temAnterior ? round1(mean(cs.map((x) => x.ant))) : null;
      const brasil = round1(mean(cs.map((x) => x.brasil)));
      return { ...e, nota, ant, brasil, comps: cs };
    });
    const nota = round1(mean(eixos.map((e) => e.nota)));
    const ant = temAnterior ? round1(mean(eixos.map((e) => e.ant))) : null;
    const brasil = round1(mean(eixos.map((e) => e.brasil)));
    const acimaBrasil = eixos.filter((e) => e.nota > e.brasil).length;

    const esc = escolasDoRecorte(f);
    const sk = scopeKey(f) + ano;
    const nEsc = Math.max(esc.length, 1);
    const minimo = 15; // % mínimo de estudantes por escola (glossário). Em entrevista apareceu 30%: a confirmar (item 7)
    const resp = {
      estudantes: { n: Math.round(nEsc * (280 + hash('e' + sk) * 160)), cob: Math.round(48 + hash('ec' + sk) * 34) },
      professores: { n: Math.round(nEsc * (22 + hash('p' + sk) * 14)), cob: Math.round(55 + hash('pc' + sk) * 35) },
      gestores: { n: Math.round(nEsc * (3 + hash('g' + sk) * 2)), cob: null },
      escolas: { n: esc.length, acima: Math.max(esc.length - Math.round(esc.length * hash('ea' + sk) * .15), 0) },
      minimo,
    };
    const respAnt = temAnterior ? {
      estudantes: Math.round(resp.estudantes.n * (.86 + hash('ea2' + sk) * .2)),
      professores: Math.round(resp.professores.n * (.86 + hash('pa2' + sk) * .2)),
      gestores: Math.round(resp.gestores.n * (.9 + hash('ga2' + sk) * .15)),
      escolas: Math.max(resp.escolas.n - Math.round(hash('sa2' + sk) * 3), 0),
    } : null;

    return { ano, temAnterior, nota, ant, brasil, acimaBrasil, eixos, comps, resp, respAnt };
  }

  /* ---------- Detalhe do componente: temas e perguntas (P2 e P6) ----------
     Temas e perguntas são fictícios, escritos para parecerem plausíveis. O instrumento real
     (eixo, componente, elemento, item, pergunta) está no DICIONARIO, ainda sem acesso. */
  const TEMAS = {
    'Recursos Financeiros': ['Repasse de verbas', 'Autonomia de gasto', 'Prestação de contas'],
    'Tempo na Escola': ['Jornada cumprida', 'Uso do contraturno', 'Pontualidade das aulas'],
    'Quadro da Equipe Escolar': ['Professores alocados', 'Equipe completa no início do ano', 'Substituições'],
    'Alimentação Escolar': ['Oferta diária de refeições', 'Qualidade das refeições', 'Espaço do refeitório'],
    'Infraestrutura': ['Salas e laboratórios', 'Manutenção', 'Acessibilidade', 'Espaços de convivência'],
    'Oferta de Insumos': ['Água e energia', 'Conectividade', 'Transporte escolar'],
    'Insumos Pedagógicos': ['Material didático', 'Equipamentos', 'Biblioteca'],
    'Tutoria': ['Encontros de tutoria', 'Vínculo tutor e estudante', 'Registro da tutoria'],
    'Formação Continuada': ['Formação em serviço', 'Aplicação em sala', 'Acompanhamento pedagógico'],
    'Planejamento Pedagógico': ['Planejamento coletivo', 'Plano de aula', 'Uso de avaliações'],
    'Recomposição': ['Avaliação diagnóstica', 'Grupos de recomposição', 'Acompanhamento da aprendizagem'],
    'Estudo Orientado': ['Rotina de estudo', 'Técnicas de estudo', 'Acompanhamento do professor'],
    'Eletivas': ['Oferta de eletivas', 'Escolha pelos estudantes', 'Culminância'],
    'Projeto de Vida': ['Aulas de projeto de vida', 'Significado para o estudante', 'Plano de vida registrado', 'Acompanhamento do plano', 'Relação com a família'],
    'Acolhimento': ['Acolhimento de início de ano', 'Acolhimento diário', 'Participação dos estudantes'],
    'Aprendizado na Prática': ['Práticas experimentais', 'Projetos interdisciplinares', 'Saídas pedagógicas'],
    'Protagonismo': ['Clubes de protagonismo', 'Líderes de turma', 'Participação em decisões'],
    'Frequência e Evasão': ['Acompanhamento da frequência', 'Busca ativa', 'Abandono'],
    'Plano de Ação': ['Plano construído com a equipe', 'Metas acompanhadas', 'Revisão do plano'],
    'Matrícula': ['Preenchimento de vagas', 'Iniciativas para novas matrículas', 'Transferências'],
    'Rotina de Sala de Aula': ['Andamento das aulas', 'Metodologias ativas', 'Clima de sala'],
    'Satisfação': ['Satisfação com a escola', 'Satisfação com o trabalho', 'Recomendação'],
    'Diversidade e Inclusão': ['Respeito e igualdade', 'Inclusão de estudantes com deficiência', 'Combate à discriminação'],
    'Saúde Mental e Comunidade Escolar': ['Bem-estar emocional', 'Relações de trabalho', 'Participação da família'],
  };
  const PUBLICOS = ['Estudantes', 'Professores', 'Equipe gestora', 'Coord. pedagógica', 'CAF'];
  const N_MIN = 5; // N mínimo para mostrar um recorte por público (regra a definir, item 5)
  const MODELOS = [
    (t) => `A escola garante ${t.toLowerCase()} ao longo do ano.`,
    (t) => `Com que frequência ${t.toLowerCase()} acontece como planejado?`,
    (t) => `Como você avalia ${t.toLowerCase()} na sua escola?`,
    (t) => `Você percebe melhora em ${t.toLowerCase()} em relação ao ano passado?`,
  ];
  const ALTS = ['Concordo totalmente', 'Concordo', 'Nem concordo nem discordo', 'Discordo', 'Discordo totalmente'];

  function dist5(nota, seed) {
    // distribuição Likert coerente com a nota (0 a 10), somando 100
    const m = nota / 10; // 0..1
    const raw = [m * m * 1.6, m * 1.1, .45, (1 - m) * 1.1, (1 - m) * (1 - m) * 1.6].map((v, i) => Math.max(.02, v * (.8 + hash(seed + i) * .4)));
    const tot = raw.reduce((a, b) => a + b, 0);
    const pct = raw.map((v) => Math.round((v / tot) * 100));
    pct[1] += 100 - pct.reduce((a, b) => a + b, 0);
    return pct;
  }

  function detalhe(f, compNome, publicos) {
    const ano = Number(f.ano);
    const base = compScore(compNome, f, ano);
    const pubs = publicos && publicos.length ? publicos : PUBLICOS;
    const sk = scopeKey(f) + ano + pubs.join('+');
    const nEsc = Math.max(escolasDoRecorte(f).length, 1);
    const eixo = EIXOS.find((e) => e.componentes.includes(compNome));
    const ci = eixo.componentes.indexOf(compNome) + 1;
    const ei = EIXOS.indexOf(eixo) + 1;
    const temas = (TEMAS[compNome] || ['Tema 1', 'Tema 2', 'Tema 3']).map((t, ti) => {
      const notaT = round1(clamp(base + r('tm' + t + sk) * 1.3, 0, 10));
      const brasilT = round1(clamp(BRASIL[compNome] + r('tb' + t) * .6, 0, 10));
      const nPerg = 2 + Math.floor(hash('np' + t) * 3);
      const perguntas = [];
      for (let q = 0; q < nPerg; q++) {
        const id = `E.${String(ei).padStart(2, '0')}.${ci}.${String(ti + 1).padStart(2, '0')}${q + 1}`;
        const quem = PUBLICOS.filter((p, pi) => hash('pq' + t + q + p) > (pi === 0 ? .35 : .55));
        if (!quem.length) quem.push('Professores');
        const alvo = quem.filter((p) => pubs.includes(p));
        const nota = round1(clamp(notaT + r('pg' + t + q + sk) * 1.4, 0, 10));
        const nPorPub = alvo.map((p) => {
          const per = { Estudantes: 300, Professores: 24, 'Equipe gestora': 2, 'Coord. pedagógica': 1.2, CAF: .9 }[p];
          return { p, n: Math.max(1, Math.round(nEsc * per * (.7 + hash('nn' + p + t + q + sk) * .5))) };
        });
        const n = nPorPub.reduce((a, b) => a + b.n, 0);
        const oculto = alvo.length > 0 && nPorPub.every((x) => x.n < N_MIN);
        perguntas.push({
          id, texto: MODELOS[(ti + q) % MODELOS.length](t), quem, alvo, nPorPub, n, oculto,
          nota, dist: dist5(nota, id + sk), peso: Math.round(10 + hash('w' + id) * 30),
          polaridade: hash('pol' + id) > .8 ? 'invertida' : 'direta',
        });
      }
      return { nome: t, nota: notaT, brasil: brasilT, perguntas };
    });
    return { comp: compNome, eixo, temas, alts: ALTS };
  }

  /* Quem respondeu as perguntas do eixo, por público */
  function respondentesEixo(f, eixoId) {
    const nEsc = Math.max(escolasDoRecorte(f).length, 1);
    const sk = scopeKey(f) + f.ano + eixoId;
    return PUBLICOS.map((p) => {
      const per = { Estudantes: 290, Professores: 23, 'Equipe gestora': 1.9, 'Coord. pedagógica': 1.1, CAF: .8 }[p];
      const n = Math.round(nEsc * per * (.75 + hash('re' + p + sk) * .4));
      // Cobertura: estudantes sobre as matrículas, professores sobre o quadro, os outros sobre as escolas com resposta
      const cob = Math.round(clamp(p === 'Estudantes' ? 48 + hash('ce' + sk) * 30 : p === 'Professores' ? 58 + hash('cp' + sk) * 32
        : p === 'Equipe gestora' ? 88 + hash('cg' + sk) * 12 : 55 + hash('cx' + p + sk) * 35, 0, 100));
      const base = p === 'Estudantes' ? 'das matrículas' : p === 'Professores' ? 'do quadro de professores' : 'das escolas com resposta';
      return { p, n, cob, base, ok: n >= N_MIN };
    });
  }

  /* ---------- NPS e satisfação (P3) ----------
     Itens de satisfação: os nomes reais do painel atual (01-contexto/painel-bi-padi.md). */
  const SATISFACAO = {
    Professores: ['Atuação dos professores', 'Atuação da gestão escolar', 'Interação com outros funcionários', 'Interação com os colegas',
      'Implementação do modelo pedagógico e de gestão', 'Reconhecimento do trabalho pela comunidade escolar', 'Recursos pedagógicos',
      'Carga de trabalho', 'Envolvimento dos estudantes'],
    'Equipe gestora': ['Interação com os estudantes', 'Interação com outros funcionários', 'Atuação da gestão escolar',
      'Reconhecimento do trabalho pela comunidade escolar', 'Implementação do modelo pedagógico e de gestão',
      'Modelo pedagógico e de gestão da escola integral', 'Envolvimento dos estudantes', 'Recursos financeiros disponíveis',
      'Quantidade de funcionários da equipe escolar', 'Infraestrutura (espaço físico)'],
  };
  const NPS_PUBLICOS = ['Estudantes', 'Professores', 'Equipe gestora'];
  const SERIES = { 'EF2 Integral': ['6º ano', '7º ano', '8º ano', '9º ano'], 'EM Integral': ['1ª série', '2ª série', '3ª série'], 'EM em transição': ['1ª série', '2ª série', '3ª série'] };
  const ZONAS = [
    { nome: 'Crítica', min: -100, max: 0 }, { nome: 'Aperfeiçoamento', min: 0, max: 50 },
    { nome: 'Qualidade', min: 50, max: 75 }, { nome: 'Excelência', min: 75, max: 100 },
  ];
  const zona = (v) => ZONAS.find((z) => v < z.max) || ZONAS[3];

  function npsParts(seed, base) {
    // base: tendência de promotores (0..1). Devolve % que somam 100 (corrige o ponto a conferir 1)
    const p = clamp(base + r('p' + seed) * .12, .15, .85);
    const d = clamp((1 - p) * (.35 + hash('d' + seed) * .35), .03, .6);
    let P = Math.round(p * 100), D = Math.round(d * 100);
    const N = 100 - P - D;
    return { P, N, D, nps: P - D };
  }
  function nps(f, serie) {
    const ano = Number(f.ano), sk = scopeKey(f), nEsc = Math.max(escolasDoRecorte(f).length, 1);
    const base = { Estudantes: .38, Professores: .55, 'Equipe gestora': .66 };
    const per = { Estudantes: 300, Professores: 25, 'Equipe gestora': 3 };
    return NPS_PUBLICOS.map((pub) => {
      const sx = pub === 'Estudantes' && serie ? serie : '';
      const cur = npsParts(pub + sk + ano + sx, base[pub]);
      const ant = ano > ANOS[0] ? npsParts(pub + sk + (ano - 1) + sx, base[pub] - .03) : null;
      const br = npsParts(pub + 'BR' + ano + sx, base[pub] - .02);
      const n = Math.round(nEsc * per[pub] * (sx ? .3 : 1) * (.8 + hash('nn' + pub + sk) * .3));
      return { pub, ...cur, n, ant, brasil: br, zona: zona(cur.nps) };
    });
  }
  function satisfacao(f, pub) {
    const sk = scopeKey(f) + f.ano;
    return (SATISFACAO[pub] || []).map((it) => {
      const m = .3 + hash('ms' + it + pub + sk) * .35, s = .3 + hash('s' + it + pub) * .2;
      const pou = .08 + hash('po' + it + sk) * .18;
      const tot = m + s + pou + .03 + hash('i' + it) * .08;
      const v = [m, s, pou, tot - m - s - pou].map((x) => Math.round((x / tot) * 100));
      v[0] += 100 - v.reduce((a, b) => a + b, 0);
      return { item: it, pct: v };
    }).sort((a, b) => b.pct[0] - a.pct[0]);
  }

  /* ---------- Escolas e regionais lado a lado (P4) ---------- */
  function tabelaEscolas(f) {
    const base = { ...f, escola: [] };
    const esc = escolasDoRecorte(base);
    return esc.map((s) => {
      const d = compute({ ...base, uf: [s.uf], regional: [s.regional], municipio: [s.municipio], escola: [s.inep] });
      const nResp = d.resp.estudantes.n + d.resp.professores.n + d.resp.gestores.n;
      const abaixo = hash('min' + s.inep + f.ano) < .08;
      return { ...s, geral: d.nota, ant: d.ant, eixos: Object.fromEntries(d.eixos.map((e) => [e.id, e.nota])),
        comps: Object.fromEntries(d.comps.map((c) => [c.nome, c.nota])), nResp, abaixo };
    });
  }
  function tabelaRegionais(f) {
    const rows = tabelaEscolas(f);
    const grupos = {};
    rows.forEach((r0) => { (grupos[r0.uf + '|' + r0.regional] = grupos[r0.uf + '|' + r0.regional] || []).push(r0); });
    return Object.entries(grupos).map(([k, rs]) => {
      const [uf, regional] = k.split('|');
      const d = compute({ ...f, uf: [uf], regional: [regional], municipio: [], escola: [] });
      return { uf, regional, nEscolas: rs.length, nResp: rs.reduce((a, b) => a + b.nResp, 0), geral: d.nota, ant: d.ant,
        eixos: Object.fromEntries(d.eixos.map((e) => [e.id, e.nota])), comps: Object.fromEntries(d.comps.map((c) => [c.nome, c.nota])), abaixo: false };
    });
  }

  /* ---------- Série histórica (P5) ---------- */
  function serieIndicador(f, ind, mesmasEscolas) {
    // ind: {tipo:'geral'|'eixo'|'comp', id}
    return ANOS.map((a) => {
      const d = compute({ ...f, ano: String(a) });
      const pick = (dd) => (ind.tipo === 'geral' ? dd.nota : ind.tipo === 'eixo' ? dd.eixos.find((e) => e.id === ind.id).nota
        : dd.comps.find((c) => c.nome === ind.id).nota);
      const brasil = ind.tipo === 'geral' ? d.brasil : ind.tipo === 'eixo' ? d.eixos.find((e) => e.id === ind.id).brasil : BRASIL[ind.id];
      const ajuste = mesmasEscolas ? r('me' + a + ind.id + scopeKey(f)) * .15 : 0;
      return { ano: a, v: round1(pick(d) + ajuste), brasil: round1(brasil - (2025 - a) * .1) };
    });
  }

  window.DATA = { EIXOS, GEO, ESCOLAS, ETAPAS, ANOS, PUBLICOS, N_MIN, NPS_PUBLICOS, SERIES, ZONAS, SATISFACAO, compute, escolasDoRecorte, detalhe, respondentesEixo, nps, satisfacao, tabelaEscolas, tabelaRegionais, serieIndicador,
    atualizadoEm: '20/11/2025 08:40' };
})();
