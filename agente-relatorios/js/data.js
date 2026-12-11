/* Dados fictícios do protótipo do agente de relatórios. Nada aqui vem do lake.
   Nomes de bases, tabelas, públicos e componentes seguem o que o cofre documenta:
   03-coleta/arquivos/2026-11-10-arquitetura-de-dados-padi.md, 01-contexto/painel-bi-padi.md e
   04-sintese/dados-e-extracao/2026-11-16-inventario-pedidos-extracao.md. Contagens e notas são inventadas. */
(function () {
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 10000) / 10000; // 0..1
  }

  /* Redes atendidas (fictício): escolas com resposta em 2025, regionais e municípios de exemplo */
  const UFS = {
    AL: { nome: 'Alagoas', escolas: 87, regionais: 13, munis: ['Maceió', 'Arapiraca'] },
    CE: { nome: 'Ceará', escolas: 298, regionais: 20, munis: ['Fortaleza', 'Sobral', 'Juazeiro do Norte'] },
    ES: { nome: 'Espírito Santo', escolas: 142, regionais: 11, munis: ['Serra', 'Vila Velha', 'Linhares'] },
    MA: { nome: 'Maranhão', escolas: 104, regionais: 19, munis: ['São Luís', 'Açailândia', 'Imperatriz'] },
    MG: { nome: 'Minas Gerais', escolas: 120, regionais: 47, munis: ['Belo Horizonte', 'Uberlândia', 'Montes Claros'] },
    MT: { nome: 'Mato Grosso', escolas: 186, regionais: 15, munis: ['Cuiabá', 'Sinop', 'Rondonópolis'] },
    PB: { nome: 'Paraíba', escolas: 231, regionais: 16, munis: ['João Pessoa', 'Campina Grande'] },
    PE: { nome: 'Pernambuco', escolas: 365, regionais: 16, munis: ['Recife', 'Caruaru', 'Petrolina'] },
    PI: { nome: 'Piauí', escolas: 158, regionais: 21, munis: ['Teresina', 'Picos', 'Parnaíba'] },
    SP: { nome: 'São Paulo', escolas: 2310, regionais: 91, munis: ['São Paulo', 'Campinas', 'Sorocaba', 'Ribeirão Preto'] },
  };
  /* Escolas do município de São Paulo (capital), para o caso de ambiguidade "São Paulo" */
  const ESCOLAS_CAPITAL_SP = 318;

  const PUBLICOS = { estudantes: 'Estudantes', professores: 'Professores', gestores: 'Equipe gestora' };
  const ETAPAS = ['EM Integral', 'EF2 Integral', 'EM em transição'];
  const ANOS = [2023, 2024, 2025];

  const EIXOS = ['Condição de Operação', 'Execução do Modelo', 'Gestão Escolar', 'Percepção da Escola'];

  /* Estrutura do instrumento: eixo > componente > item > pergunta.
     FICTÍCIA: os nomes de eixo e de componente seguem o que o cofre documenta, mas a distribuição dos componentes
     nos eixos, os itens e as perguntas são inventados para o protótipo. A estrutura real depende do modelo de
     dados da PADI (tabela dim_itens do dicionário do instrumento). */
  const ESTRUTURA = {
    'Condição de Operação': {
      'Infraestrutura': {
        'Salas e espaços de aula': ['As salas comportam a turma com conforto?', 'Há espaço para atividades em grupo?'],
        'Laboratórios e quadras': ['Os laboratórios estão em uso regular?', 'A quadra atende às turmas?'],
        'Conectividade': ['A internet funciona durante as aulas?', 'Há equipamentos suficientes para os estudantes?'] },
      'Alimentação Escolar': {
        'Qualidade da refeição': ['A refeição é variada?', 'A refeição chega em boa temperatura?'],
        'Tempo e espaço do refeitório': ['O tempo de refeição é suficiente?', 'O refeitório comporta as turmas?'],
        'Cardápio e restrições': ['O cardápio respeita restrições alimentares?', 'O cardápio é divulgado com antecedência?'] },
      'Frequência e Evasão': {
        'Presença dos estudantes': ['Os estudantes chegam no horário?', 'As faltas são acompanhadas toda semana?'],
        'Busca ativa': ['A escola procura quem deixou de vir?', 'As famílias são avisadas das faltas?'],
        'Risco de abandono': ['Há lista de estudantes em risco?', 'Existe plano para cada caso?'] } },
    'Execução do Modelo': {
      'Projeto de Vida': {
        'Aulas de projeto de vida': ['As aulas acontecem toda semana?', 'As aulas seguem o material do programa?'],
        'Plano individual': ['Cada estudante tem um plano de vida?', 'O plano é revisto ao longo do ano?'],
        'Conexão com o futuro': ['A escola apresenta caminhos após o ensino médio?', 'Os estudantes conversam sobre carreira?'] },
      'Tutoria': {
        'Encontros de tutoria': ['O tutor se reúne com o estudante todo mês?', 'O encontro tem tempo reservado na agenda?'],
        'Vínculo com o tutor': ['O estudante confia no tutor?', 'O tutor conhece a história do estudante?'],
        'Registro e acompanhamento': ['Os encontros são registrados?', 'O registro orienta as próximas ações?'] },
      'Eletivas': {
        'Oferta de eletivas': ['A escola oferece opções variadas?', 'A oferta muda a cada semestre?'],
        'Escolha pelos estudantes': ['O estudante escolhe a eletiva que quer?', 'A escolha respeita o interesse da turma?'],
        'Aprendizagem nas eletivas': ['A eletiva tem objetivo claro?', 'O estudante vê sentido no que aprende?'] } },
    'Gestão Escolar': {
      'Formação Continuada': {
        'Planejamento da formação': ['A formação segue um calendário?', 'Os temas respondem às necessidades da equipe?'],
        'Participação dos professores': ['Os professores participam dos encontros?', 'Há tempo na jornada para a formação?'],
        'Aplicação em sala': ['O que se aprende chega à sala de aula?', 'A gestão acompanha o uso em sala?'] },
      'Estudo Orientado': {
        'Horário de estudo': ['O estudo orientado tem horário fixo?', 'O horário é respeitado?'],
        'Acompanhamento do professor': ['O professor orienta durante o estudo?', 'O professor sabe a dificuldade de cada um?'],
        'Hábitos de estudo': ['Os estudantes planejam o que vão estudar?', 'Os estudantes terminam as tarefas?'] },
      'Recomposição': {
        'Diagnóstico de aprendizagem': ['Há avaliação de entrada das turmas?', 'O resultado chega aos professores?'],
        'Plano de recomposição': ['Existe plano para quem está atrás?', 'O plano é revisto a cada bimestre?'],
        'Resultado da recomposição': ['Os estudantes avançam depois do plano?', 'A gestão acompanha o avanço?'] } },
    'Percepção da Escola': {
      'Acolhimento': {
        'Recepção dos estudantes': ['O estudante se sente bem-vindo?', 'Há ações de recepção no começo do ano?'],
        'Convivência': ['A convivência entre colegas é respeitosa?', 'Os conflitos são resolvidos com diálogo?'],
        'Escuta da escola': ['A escola ouve o que os estudantes dizem?', 'As sugestões viram ações?'] },
      'Protagonismo': {
        'Participação em decisões': ['Os estudantes opinam nas decisões da escola?', 'O grêmio é ouvido pela gestão?'],
        'Projetos dos estudantes': ['Os estudantes criam projetos próprios?', 'A escola apoia esses projetos?'],
        'Liderança estudantil': ['Há líderes de turma ativos?', 'Os líderes têm espaço para falar?'] },
      'Satisfação': {
        'Com a escola': ['O estudante recomendaria a escola?', 'O estudante gosta de vir à escola?'],
        'Com a carga de trabalho': ['A carga de trabalho é adequada?', 'Sobra tempo para planejar as aulas?'],
        'Com a gestão': ['A gestão está presente no dia a dia?', 'A gestão resolve os problemas que aparecem?'] } },
  };
  /* Componentes que o agente reconhece no texto (nomes reais do instrumento) */
  const COMPONENTES = [].concat(...Object.values(ESTRUTURA).map((e) => Object.keys(e)));
  const EIXO_DE = {};
  Object.entries(ESTRUTURA).forEach(([eixo, comps]) => Object.keys(comps).forEach((c) => { EIXO_DE[c] = eixo; }));

  /* Implantação (fictício): ano em que cada escola entrou no programa. Sem dado real por escola, o protótipo usa
     a fatia de escolas de cada ano (sobre o total da rede, com uma variação por rede) para as contagens.
     Escola "em implantação" = entrou de EM_IMPLANTACAO_DESDE em diante (regra inventada; depende do time técnico). */
  const IMPL_ANOS = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
  const EM_IMPLANTACAO_DESDE = 2024;
  const IMPL_PESO = { 2019: 0.12, 2020: 0.10, 2021: 0.13, 2022: 0.15, 2023: 0.17, 2024: 0.19, 2025: 0.14 };
  function implPorUF(uf) {
    const raw = {}; let tot = 0;
    IMPL_ANOS.forEach((a) => { raw[a] = IMPL_PESO[a] * (0.75 + 0.5 * hash(uf + a)); tot += raw[a]; });
    IMPL_ANOS.forEach((a) => { raw[a] /= tot; });
    return raw;
  }

  /* Dicionário de jargão de Operações (fictício e pequeno). São termos que o agente não trata sozinho:
     ele pergunta o que a pessoa quis dizer antes de mexer no pedido. A lista real depende do time técnico
     com o analista de dados. {a} é o ano mais recente do pedido e {b} o anterior.
     efeito (o que a opção aplica): comparar-anos, comparar-estado, comparar-brasil, medida-participacao, nenhum.
     entende: complemento da nota "Entendi “termo” como ...". */
  const JARGAO = [
    { id: 'delta', termo: 'delta', padrao: /\bdeltas?\b/, tipo: 'Termo novo',
      pergunta: 'Não reconheci “delta”. Você quer a diferença entre {a} e {b}?',
      opcoes: [
        { v: 'anos', label: 'Diferença entre anos', desc: 'Compara {a} com {b} e mostra a variação', efeito: 'comparar-anos', entende: 'a variação {b} → {a}', rec: true },
        { v: 'outra', label: 'Outra coisa: explicar', desc: 'Você escreve o que quis dizer e eu ajusto', efeito: 'nenhum' }] },
    { id: 'gap', termo: 'gap', padrao: /\bgaps?\b/, tipo: 'Termo novo',
      pergunta: 'Não reconheci “gap”. Distância para qual referência?',
      opcoes: [
        { v: 'estado', label: 'Diferença para a média do estado', desc: 'Compara cada escola com a média da própria rede', efeito: 'comparar-estado', entende: 'a diferença para a média do estado', rec: true },
        { v: 'brasil', label: 'Diferença para a média Brasil', desc: 'Compara com a média de todas as redes', efeito: 'comparar-brasil', entende: 'a diferença para a média Brasil' },
        { v: 'anos', label: 'Diferença entre anos', desc: 'Compara {a} com {b}', efeito: 'comparar-anos', entende: 'a variação {b} → {a}' },
        { v: 'outra', label: 'Outra coisa: explicar', desc: 'Você escreve o que quis dizer e eu ajusto', efeito: 'nenhum' }] },
    { id: 'variacao', termo: 'variação', padrao: /variac(ao|oes)|evoluc(ao|oes)|evoluiu|cresceu|\bcaiu\b/, tipo: 'Ambiguidade',
      quando: (s) => (s.anos || []).length < 2 && !(s.comparar || []).some((c) => c === 'anos' || c === 'anterior'),
      pergunta: 'Para mostrar a variação preciso de dois anos. Quer comparar {a} com {b}?',
      opcoes: [
        { v: 'anos', label: 'Comparar {a} com {b}', desc: 'Traz os dois anos e a variação entre eles', efeito: 'comparar-anos', entende: 'a variação {b} → {a}', rec: true },
        { v: 'outra', label: 'Outra coisa: explicar', desc: 'Você escreve o que quis dizer e eu ajusto', efeito: 'nenhum' }] },
    { id: 'cobertura', termo: 'cobertura', padrao: /cobertura|abrangencia/, tipo: 'Termo novo',
      quando: (s) => s.medida !== 'participacao',
      pergunta: 'Não reconheci “cobertura”. Você quer a participação: quantos responderam sobre quantos eram esperados?',
      opcoes: [
        { v: 'participacao', label: 'Participação', desc: 'Respondentes, esperados e % de participação', efeito: 'medida-participacao', entende: 'a medida Participação', rec: true },
        { v: 'outra', label: 'Outra coisa: explicar', desc: 'Você escreve o que quis dizer e eu ajusto', efeito: 'nenhum' }] },
  ];
  /* Termos que o agente já entende por outro nome. Aparecem numa nota curta, para a pessoa ver a tradução. */
  const SINONIMOS = [
    { padrao: /taxa de resposta|taxa de participacao/, termo: 'taxa de resposta', como: 'a medida Participação', medida: 'participacao' },
    { padrao: /\badesao\b/, termo: 'adesão', como: 'a medida Participação', medida: 'participacao' },
    { padrao: /quantos responderam/, termo: 'quantos responderam', como: 'a medida Participação', medida: 'participacao' },
  ];
  /* Redes que ainda não estão nas bases (o agente avisa e não quebra) */
  const UFS_FORA = ['Acre', 'Amapá', 'Amazonas', 'Bahia', 'Distrito Federal', 'Goiás', 'Mato Grosso do Sul', 'Pará', 'Paraná', 'Rio de Janeiro',
    'Rio Grande do Norte', 'Rio Grande do Sul', 'Rondônia', 'Roraima', 'Santa Catarina', 'Sergipe', 'Tocantins'];

  /* ---------- Catálogo de bases ---------- */
  const BASES = [
    { id: 'notas', nome: 'PADI · Notas por eixo e componente', cat: 'padi', tabela: 'padi_prd.sch_gold.ft_nota_componentes_agg',
      descricao: 'Notas de 0 a 10 do indicador geral, dos 4 eixos, dos componentes e dos elementos. É a base do painel de resultados.',
      nivel: ['Escola', 'Regional', 'Estado', 'Brasil'], anos: [2023, 2024, 2025], publicos: ['Ponderado entre públicos'],
      campos: ['Indicador geral', 'Nota por eixo', 'Nota por componente', 'Nota por elemento', 'Peso do item', 'Média Brasil'],
      cruza: ['Cadastro de escolas (INEP)', 'IDEB e SAEB (INEP)', 'Dicionário do instrumento'],
      atualizada: '20/11/2026', status: 'atualizada', novidade: 'Ciclo 2025 publicado',
      exemplos: ['Série histórica de Projeto de Vida de 2023 a 2025 em MT, separando jornada 7h e 9h', 'Quais escolas são detratoras em Projeto de Vida em SP?'],
      pedidos: 'A7, A13, A17, A24 a A28' },
    { id: 'nps', nome: 'PADI · NPS por público', cat: 'padi', tabela: 'padi_prd.sch_gold.ft_nps_publicos',
      descricao: 'NPS de estudantes, professores e equipe gestora, com os percentuais e as contagens de promotores, neutros e detratores.',
      nivel: ['Escola', 'Regional', 'Estado', 'Brasil'], anos: [2023, 2024, 2025], publicos: ['Estudantes', 'Professores', 'Equipe gestora'],
      campos: ['NPS', '% Promotores', '% Neutros', '% Detratores', 'Contagem por categoria', 'N de respondentes'],
      cruza: ['Cadastro de escolas (INEP)', 'NPS Brasil'],
      atualizada: '20/11/2026', status: 'atualizada', novidade: 'Ciclo 2025 publicado',
      exemplos: ['Quero o NPS das escolas de São Paulo em 2025, comparando com 2024'],
      pedidos: 'A3, A20' },
    { id: 'alternativas', nome: 'PADI · Respostas por alternativa', cat: 'padi', tabela: 'padi_prd.sch_gold.ft_resultado_alternativas_escolas',
      descricao: 'Para cada pergunta, quantos responderam cada alternativa e o percentual sobre o total de respondentes da questão.',
      nivel: ['Escola', 'Regional', 'Estado'], anos: [2024, 2025], publicos: ['Estudantes', 'Professores', 'Equipe gestora'],
      campos: ['Questão', 'Subquestão', 'Alternativa', 'N que marcou', '% do total da questão', 'Público'],
      cruza: ['Cadastro de escolas (INEP)', 'Dicionário do instrumento'],
      atualizada: '20/11/2026', status: 'atualizada', novidade: 'Percentual por alternativa preenchido',
      exemplos: ['Respostas por alternativa das perguntas de Tutoria no Piauí em 2025, por público'],
      pedidos: 'A9, A10, A11' },
    { id: 'satisfacao', nome: 'PADI · Satisfação por item', cat: 'padi', tabela: 'padi_prd.sch_gold.ft_satisfacao_escolas',
      descricao: 'Satisfação de professores e equipe gestora com cada item avaliado, em 4 níveis, de muito satisfeito a insatisfeito.',
      nivel: ['Escola', 'Regional', 'Estado'], anos: [2024, 2025], publicos: ['Professores', 'Equipe gestora'],
      campos: ['Item avaliado', '% Muito satisfeito', '% Satisfeito', '% Pouco satisfeito', '% Insatisfeito'],
      cruza: ['Cadastro de escolas (INEP)'],
      atualizada: '20/11/2026', status: 'atualizada', novidade: '',
      exemplos: ['Satisfação dos professores com a carga de trabalho em PE, por regional, 2024 e 2025'],
      pedidos: 'A3' },
    { id: 'participacao', nome: 'PADI · Participação e respondentes', cat: 'coleta', tabela: 'padi_prd.sch_gold.ft_stats_respondentes',
      descricao: 'Quantos responderam por escola e público, o percentual de participação e se a escola entrou na conta do resultado.',
      nivel: ['Escola', 'Regional', 'Estado'], anos: [2023, 2024, 2025], publicos: ['Estudantes', 'Professores', 'Equipe gestora'],
      campos: ['Respondentes', 'Esperados', '% de participação', 'Escola contabilizada (sim ou não)', 'Motivo da exclusão'],
      cruza: ['Cadastro de escolas (INEP)'],
      atualizada: '20/11/2026', status: 'atualizada', novidade: '',
      exemplos: ['Participação por público nas escolas da Paraíba em 2025, por regional'],
      pedidos: 'B4, B5' },
    { id: 'cadastro', nome: 'Cadastro de escolas ISG', cat: 'contexto', tabela: 'padi_prd.sch_silver.dim_escolas',
      descricao: 'Dados de cada escola apoiada. Entra em todo relatório para dar nome, local e os recortes de contexto.',
      nivel: ['Escola'], anos: [2023, 2024, 2025], publicos: [],
      campos: ['INEP', 'Nome da escola', 'UF, regional e município', 'Jornada 7h ou 9h', 'Oferta técnica ou propedêutica', 'Ano de implantação', 'INSE (parcial)'],
      cruza: ['Todas as bases, pelo código INEP'],
      atualizada: '18/11/2026', status: 'atualizada', novidade: '',
      exemplos: [], pedidos: 'A17, A25 a A28' },
    { id: 'dicionario', nome: 'Dicionário do instrumento', cat: 'contexto', tabela: 'DICIONARIO.xlsx · dim_itens',
      descricao: 'Estrutura da pesquisa: eixo, componente, elemento e item, com o peso de cada item e o público que responde. Cerca de 500 itens.',
      nivel: ['Item'], anos: [2024, 2025], publicos: ['Todos'],
      campos: ['Eixo', 'Componente', 'Elemento', 'Item', 'Peso na nota', 'Público que responde'],
      cruza: ['Notas por componente', 'Respostas por alternativa'],
      atualizada: '10/11/2026', status: 'atualizada', novidade: '',
      exemplos: [], pedidos: 'A23' },
    { id: 'ideb', nome: 'IDEB e SAEB por escola', cat: 'externa', tabela: 'padi_prd.sch_gold.ext_ideb_escolas',
      descricao: 'IDEB, proficiência SAEB e fluxo por escola, ligados pelo INEP. O IDEB mais recente é o de 2023.',
      nivel: ['Escola'], anos: [2019, 2021, 2023], publicos: [],
      campos: ['IDEB', 'Meta IDEB', 'Proficiência SAEB (LP e MT)', 'Indicador de fluxo'],
      cruza: ['Cadastro de escolas (INEP)', 'Notas por componente'],
      atualizada: '25/11/2026', status: 'nova', novidade: 'Nova base disponível',
      exemplos: ['Cruzar a nota da PADI com o IDEB por escola no Espírito Santo'],
      pedidos: 'A18, A22' },
    { id: 'avaliacoes', nome: 'Avaliações estaduais (SARESP e outras)', cat: 'externa', tabela: 'a definir',
      descricao: 'Resultados das avaliações próprias de cada estado. Em preparação: cada rede tem formato diferente.',
      nivel: ['Escola'], anos: [], publicos: [], campos: ['Proficiência', 'Nível de desempenho'], cruza: ['Cadastro de escolas (INEP)'],
      atualizada: '', status: 'em-breve', novidade: 'Previsão: 1º trimestre de 2027', exemplos: [], pedidos: 'A19' },
    { id: 'sonho', nome: 'Projetos do Sonho Grande por escola', cat: 'externa', tabela: 'a definir',
      descricao: 'Quais escolas receberam qual apoio e em que período, para ler a PADI à luz da intervenção.',
      nivel: ['Escola'], anos: [], publicos: [], campos: ['Projeto', 'Período', 'Escolas atendidas'], cruza: ['Cadastro de escolas (INEP)'],
      atualizada: '', status: 'em-breve', novidade: 'Em levantamento com a área', exemplos: [], pedidos: 'A21' },
  ];
  /* Cobertura de cada base (C6, fictícia): redes (UFs de DATA.UFS) e anos. Em breve: ainda sem cobertura.
     A coleta de satisfação e de alternativas começou em 2024 e ainda não chegou a Alagoas. */
  const TODAS_UFS = Object.keys(UFS);
  BASES.forEach((b) => {
    const sem = b.status === 'em-breve';
    const ufs = sem ? [] : (['alternativas', 'satisfacao'].includes(b.id) ? TODAS_UFS.filter((u) => u !== 'AL') : TODAS_UFS.slice());
    b.cobertura = { ufs, anos: sem ? [] : b.anos.slice() };
  });
  const CATEGORIAS = { padi: 'Resultados da PADI', coleta: 'Coleta da PADI', contexto: 'Contexto da escola', externa: 'Bases externas' };

  /* ---------- Relatórios já pedidos (fila inicial da demo) ---------- */
  const hoje = new Date(2026, 10, 27, 9, 20);
  const dt = (d, h, m) => new Date(2026, 10, d, h, m).toISOString();
  const SEED = [
    { id: 'r6', criadoEm: dt(27, 9, 12), status: 'processando', fav: false, duracao: 45000,
      spec: { medida: 'notas', foco: 'Projeto de Vida', publicos: ['estudantes'], ufs: ['SP'], etapa: 'EM Integral', anos: [2025],
        comparar: ['estado'], agrupar: 'escola', abrir: [], cruzar: [], filtro: 'criticas', saida: 'uma-aba' },
      geradoEm: null },
    { id: 'r5', criadoEm: dt(26, 16, 12), status: 'concluido', fav: true,
      spec: { medida: 'nps', publicos: ['estudantes', 'professores'], ufs: ['SP'], etapa: 'EM Integral', anos: [2024, 2025],
        comparar: ['anos'], escolas: 'mesmas', agrupar: 'escola', abrir: [], cruzar: [], filtro: 'todas', saida: 'aba-publico' },
      geradoEm: dt(26, 16, 19) },
    { id: 'r4', criadoEm: dt(25, 10, 3), status: 'concluido', fav: true,
      spec: { medida: 'notas', foco: 'Projeto de Vida', publicos: ['estudantes', 'professores', 'gestores'], ufs: ['MT'], etapa: 'EM Integral', anos: [2023, 2024, 2025],
        comparar: ['anos'], escolas: 'mesmas', agrupar: 'regional', abrir: ['jornada'], cruzar: [], filtro: 'todas', saida: 'uma-aba' },
      geradoEm: dt(25, 10, 9), qualidade: { voto: 'up', itens: ['certo', 'formato'], texto: '', contato: false, enviado: true, em: dt(25, 11, 2) } },
    { id: 'r3', criadoEm: dt(25, 14, 30), status: 'concluido', fav: false,
      spec: { medida: 'notas', foco: 'geral', publicos: ['estudantes', 'professores', 'gestores'], ufs: ['ES'], etapa: 'EM Integral', anos: [2025],
        comparar: ['nenhuma'], agrupar: 'escola', abrir: [], cruzar: ['ideb'], filtro: 'todas', saida: 'uma-aba' },
      geradoEm: dt(25, 14, 41) },
    { id: 'r2', criadoEm: dt(18, 9, 47), status: 'concluido', fav: false,
      spec: { medida: 'participacao', publicos: ['estudantes', 'professores', 'gestores'], ufs: ['PB'], etapa: 'EM Integral', anos: [2025],
        comparar: ['nenhuma'], agrupar: 'regional', abrir: [], cruzar: [], filtro: 'todas', saida: 'uma-aba' },
      geradoEm: dt(18, 9, 52), versoes: [{ n: 1, geradoEm: dt(18, 9, 52), datas: { participacao: '10/11/2026', cadastro: '18/11/2026' } }] },
    { id: 'r1', criadoEm: dt(12, 15, 5), status: 'concluido', fav: false,
      spec: { medida: 'alternativas', foco: 'Tutoria', publicos: ['estudantes', 'professores'], ufs: ['PI'], etapa: 'EM Integral', anos: [2024],
        comparar: ['nenhuma'], agrupar: 'escola', abrir: [], cruzar: [], filtro: 'todas', saida: 'aba-publico' },
      geradoEm: dt(22, 14, 19),
      versoes: [{ n: 1, geradoEm: dt(12, 15, 11), datas: { alternativas: '05/11/2026', dicionario: '05/11/2026', cadastro: '05/11/2026' } },
        { n: 2, geradoEm: dt(22, 14, 19), datas: { alternativas: '20/11/2026', dicionario: '10/11/2026', cadastro: '18/11/2026' } }] },
  ];

  /* Exemplos de pedido na tela inicial do chat (cada um responde a um pedido real do inventário) */
  const EXEMPLOS = [
    { txt: 'Quero o NPS das escolas de São Paulo em 2025, comparando com 2024', ref: 'A3, A14' },
    { txt: 'Série histórica de Projeto de Vida de 2023 a 2025 em MT, separando jornada 7h e 9h', ref: 'A17, A25' },
    { txt: 'Quais escolas são detratoras em Projeto de Vida em SP?', ref: 'A8' },
    { txt: 'Cruzar a nota da PADI com o IDEB por escola no Espírito Santo', ref: 'A18, A22' },
  ];

  window.DATA = { hash, UFS, ESCOLAS_CAPITAL_SP, PUBLICOS, ETAPAS, ANOS, EIXOS, COMPONENTES, ESTRUTURA, EIXO_DE, IMPL_ANOS, EM_IMPLANTACAO_DESDE, implPorUF,
    JARGAO, SINONIMOS, UFS_FORA, BASES, CATEGORIAS, SEED, EXEMPLOS, hoje,
    usuario: { nome: 'Você', area: 'Qualidade' } };
})();
