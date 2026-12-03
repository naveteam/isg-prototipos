/* P7 Sobre os dados (mudança M14) e P8 Contexto da escola (mudança M15, fase 2).
   As duas são páginas ocultas no Power BI: uma abre pelo botão "? Dados" e a outra por drillthrough. */
(function () {
  const { icon, f1, note, tag, scaleBar, legendItem, esc } = UI;

  /* ---------- P7 Sobre os dados ----------
     Página de texto em perguntas e respostas (sem acordeão: o Power BI não tem esse recurso nativo).
     Cada resposta tem texto, um exemplo de como o dado aparece no painel e um botão para a página
     onde ele está. No Power BI: página alta com rolagem, caixas de texto, imagens dos visuais e
     botões de navegação de página. Textos a partir do cofre; exemplos numéricos são fictícios. */
  const LIKERT = ['#12805C', '#6CC3A0', '#C9C5D3', '#E8912A', '#C8381A'];
  const ZCOL = ['#C8381A', '#E8912A', '#6CC3A0', '#12805C'];
  const fig = (titulo, corpo, legenda) => `<figure class="faq-fig"><figcaption class="faq-fig-t">${icon('view')}${titulo}</figcaption>
    <div class="faq-fig-body">${corpo}</div>${legenda ? `<p class="faq-fig-leg">${legenda}</p>` : ''}</figure>`;

  const SECOES = [
    { id: 'calculo', t: 'Como a nota é calculada?', icon: 'dashboard',
      p: [
        'A pesquisa se organiza em 5 níveis, do mais amplo ao mais detalhado: <b>eixo</b>, <b>componente</b>, <b>tema</b> (no instrumento, "elemento"), <b>item</b> e <b>pergunta</b>. São 4 eixos e 24 componentes.',
        'Cada resposta vira uma pontuação de 0 a 10: a pontuação da alternativa escolhida, dividida pela pontuação máxima, vezes 10. Numa pergunta de 5 alternativas, "concordo totalmente" vale 10, "concordo" 7,5, "nem concordo nem discordo" 5, "discordo" 2,5 e "discordo totalmente" 0.',
        'A nota de qualquer recorte é calculada a partir das respostas individuais de todo o recorte, e nunca pela média das notas das escolas. Por isso a nota de uma regional não é a média das suas escolas.',
        'Pelo mesmo motivo, a nota pode mudar de um ano para outro sem que a escola tenha mudado: basta mudar quem respondeu ou quantas pessoas responderam.',
      ],
      ex: '<b>Exemplo fictício:</b> se 40 pessoas respondem uma pergunta e a soma das pontuações é 284, a nota da pergunta é 284 ÷ 40 = <b>7,1</b>.',
      viz: () => fig('Como aparece na Visão Geral', `<div class="kpi-row"><div class="kpi num">7,1</div><div class="deltas">${UI.delta(7.1, 7.0, 'vs 2024')}${UI.delta(7.1, 7.2, 'vs Brasil')}</div></div>${scaleBar(7.1, 7.2)}`,
        'A barra vai de 0 a 10. O traço azul é a média Brasil.'),
      links: [['Ver a nota geral', '#/visao-geral'], ['Ver os componentes', '#/eixos']],
      pend: 'A confirmar: o peso de cada item, componente e público na nota. Ele está no dicionário do instrumento, ainda sem acesso.' },

    { id: 'variacao', t: 'Como ler as setas e a média Brasil?', icon: 'roadmap',
      p: [
        'Toda nota aparece com duas comparações. <b>"vs 2024"</b> é a diferença, em pontos, para a nota do ano anterior no mesmo recorte. <b>"vs Brasil"</b> é a diferença para a média Brasil.',
        'A seta e a cor andam juntas: ▲ verde quando a nota está acima da referência e ▼ vermelho quando está abaixo. O número entre parênteses é a própria referência.',
        'A <b>média Brasil</b> é a nota de todas as escolas participantes do país, na mesma etapa e no mesmo ano. Ela não muda com os seus filtros nem com o seu nível de acesso, e só fica pronta quando a coleta fecha em todos os estados.',
        'Quando não há ano anterior para comparar, o painel mostra <b>"Sem ano anterior comparável"</b> no lugar de um traço ou de "+0,0", que pareciam erro de carga.',
      ],
      ex: '<b>Exemplo fictício:</b> "▲ +0,3 vs 2024 (7,1)" quer dizer que a nota subiu 0,3 ponto em relação a 2024, quando era 7,1.',
      viz: () => fig('Como aparece nos cartões', `<div class="deltas big">${UI.delta(7.4, 7.1, 'vs 2024')}${UI.delta(7.4, 7.6, 'vs Brasil')}${UI.delta(7.4, null, '')}</div>`,
        'Em pontos percentuais (pp), como no NPS, 2 pp são 2 de cada 100 respondentes.'),
      links: [['Ver na Visão Geral', '#/visao-geral'], ['Ver a evolução dos anos', '#/evolucao']],
      pend: 'A confirmar: se a média Brasil respeita os filtros de modalidade e carga horária, e se a comparação com o ano anterior considera só as mesmas escolas.' },

    { id: 'nps', t: 'Como ler o NPS?', icon: 'user--feedback',
      p: [
        'O NPS mede o quanto cada público recomendaria a escola. A pergunta é: <b>de 0 a 10, o quanto você recomendaria a escola?</b>',
        'Quem responde 9 ou 10 é <b>promotor</b>, 7 ou 8 é <b>neutro</b> e de 0 a 6 é <b>detrator</b>. O NPS é o percentual de promotores menos o percentual de detratores, e vai de −100 a 100.',
        'O resultado cai numa de 4 zonas: <b>Crítica</b> (−100 a 0), <b>Aperfeiçoamento</b> (0 a 50), <b>Qualidade</b> (50 a 75) e <b>Excelência</b> (75 a 100).',
        'Professores e equipe gestora também avaliam a satisfação com aspectos da escola, em 4 níveis. Estudantes não respondem esses itens.',
      ],
      ex: '<b>Exemplo fictício:</b> com 60% de promotores, 15% de neutros e 25% de detratores, o NPS é 60 − 25 = <b>35</b>, na zona Aperfeiçoamento.',
      viz: () => fig('Como aparece em NPS e Satisfação', `${UI.stack([25, 15, 60], ['#C8381A', '#C9C5D3', '#12805C'], { h: 30, fg: ['#fff', '#1E1A26', '#fff'], labels: ['Detratores', 'Neutros', 'Promotores'] })}
        <div class="zbar mini-z">${[100, 50, 25, 25].map((w, k) => `<span style="flex:${w};background:${ZCOL[k]}"></span>`).join('')}<b class="zmark" style="left:calc(${(35 + 100) / 2}% - 2px)"></b></div>
        <div class="legend">${legendItem('#C8381A', 'Detratores')}${legendItem('#C9C5D3', 'Neutros')}${legendItem('#12805C', 'Promotores')}</div>`,
        'Em cima, a divisão das respostas. Embaixo, a posição do NPS nas 4 zonas.'),
      links: [['Ver NPS e Satisfação', '#/nps']],
      pend: 'A confirmar com a Visagio: os cortes das faixas, a qual zona pertencem os limites (0, 50 e 75) e o enunciado exato da pergunta para cada público.' },

    { id: 'cobertura', t: 'Quais escolas entram na conta?', icon: 'building', tag: 'lake',
      p: [
        'Entram na conta as escolas com respostas suficientes. O mínimo por escola é <b>1 resposta da direção</b>, <b>3 de professores</b> e <b>15% das matrículas de estudantes</b>.',
        'Escolas abaixo do mínimo aparecem na tabela de Comparar sem nota, com o número de respostas em vermelho.',
        'Ficam fora da conta as escolas socioeducativas e alguns casos de etapa mista. Uma mesma resposta pode contar para EM Integral e para EF2 Integral, então somar as etapas não fecha o total.',
        'Por esses motivos, o total de escolas do painel pode não bater com outras listas.',
        'Quando um público tem menos de 5 respostas num recorte, o resultado dele fica oculto nos recortes por público, para proteger o anonimato de quem respondeu.',
      ],
      viz: () => fig('Como aparece em Eixos', `<div class="faq-donuts">${[['education', 65, 'Estudantes', 'das matrículas'], ['user--multiple', 83, 'Professores', 'do quadro']].map(([ic, v, n, b]) => `<div>${UI.donut(v, ic, { size: 80 })}<b>${n}</b><span class="muted">${v}% ${b}</span></div>`).join('')}</div>`,
        'O anel mostra a parte de cada público que respondeu.'),
      links: [['Ver quem respondeu', '#/eixos'], ['Ver as escolas em Comparar', '#/comparar']],
      pend: 'A confirmar: o glossário diz 15% de estudantes e 3 professores, mas em entrevista apareceram 30% e 5. Falta também a regra exata de exclusão de escolas.' },

    { id: 'escala', t: 'O que significa cada número da escala?', icon: 'information',
      p: [
        'Todas as notas do painel vão de 0 a 10, e <b>10 é sempre a melhor situação</b>.',
        'Em perguntas sobre problemas, como "falta água na escola", concordar é ruim. Nesses casos a pontuação é invertida, para que 10 continue querendo dizer que o problema não acontece.',
        'Não existe faixa oficial de "bom" ou "ruim". Para ler uma nota, compare com a média Brasil e com o ano anterior. As cores da tabela de Comparar ajudam a achar diferenças, mas não são faixas oficiais.',
      ],
      viz: () => fig('Como aparece em Explorar perguntas', `${UI.stack([30, 27, 21, 15, 7], LIKERT, { h: 26, fg: ['#fff', '#0B3D2B', '#1E1A26', '#3D2000', '#fff'], labels: ['Concordo totalmente', 'Concordo', 'Neutro', 'Discordo', 'Discordo totalmente'] })}
        <table class="faq-pts"><tr><th>Alternativa</th><th>Pontos</th></tr>${[['Concordo totalmente', '10'], ['Concordo', '7,5'], ['Nem concordo nem discordo', '5'], ['Discordo', '2,5'], ['Discordo totalmente', '0']].map(([a, b], k) => `<tr><td><i style="background:${LIKERT[k]}"></i>${a}</td><td class="num">${b}</td></tr>`).join('')}</table>`,
        'Numa pergunta sobre um problema, a coluna de pontos se inverte.'),
      links: [['Ver as perguntas', '#/explorar']],
      pend: 'Pendente com o ISG: as faixas de maturidade (o que é nota boa ou ruim), fora do escopo da Nav9. A confirmar: se a polaridade foi unificada em todo o instrumento.' },

    { id: 'glossario', t: 'O que quer dizer cada termo?', icon: 'task',
      dl: [
        ['Eixo', 'Grande tema da pesquisa. São 4: Condição de Operação, Execução do Modelo, Gestão Escolar e Percepção da Escola.'],
        ['Componente', 'Parte de um eixo, como Tutoria ou Alimentação Escolar. São 24 no total.'],
        ['Tema', 'Parte de um componente, que reúne algumas perguntas. No instrumento se chama "elemento".'],
        ['Item e pergunta', 'O item agrupa as perguntas, com um código como E.01.1.01. A pergunta é o enunciado aplicado a um público.'],
        ['Média Brasil', 'Nota de todas as escolas participantes do país, na mesma etapa e ano. Não muda com os seus filtros.'],
        ['N', 'Número de pessoas que responderam.'],
        ['pp', 'Pontos percentuais: 2 pp são 2 de cada 100 respondentes.'],
        ['CP e CAF', 'Coordenação pedagógica e coordenação administrativo-financeira. Em SP não existe CAF.'],
        ['Etapa', 'EF2 Integral (6º ao 9º ano), EM Integral e EM em transição.'],
      ],
      viz: () => fig('Os níveis da pesquisa', `<ol class="faq-tree">${[['Eixo', 'Execução do Modelo'], ['Componente', 'Projeto de Vida'], ['Tema', 'Aulas de projeto de vida'], ['Pergunta', '“A escola garante aulas de projeto de vida ao longo do ano.”']].map(([a, b], k) => `<li style="margin-left:${k * 18}px"><span>${a}</span>${b}</li>`).join('')}</ol>`,
        'Exemplo com nomes reais de eixo e componente. Tema e pergunta são fictícios.'),
      links: [['Navegar pelos níveis em Explorar', '#/explorar']] },

    { id: 'ajuda', t: 'Onde peço ajuda?', icon: 'headset', tag: 'parcial',
      p: [
        'Cada tipo de dúvida tem um caminho:',
      ],
      cards: [
        ['locked' , 'Acesso', 'Não consigo entrar ou não vejo minha escola: fale com o suporte do portal.'],
        ['information', 'Dado', 'Um número parece errado ou falta uma escola: fale com o analista de qualidade do seu cluster.'],
        ['user--feedback', 'Interpretação', 'Não sei como ler um resultado: comece por esta página e, se continuar, fale com o analista do seu cluster.'],
      ],
      p2: 'O relatório em PDF de cada escola continua disponível no portal.',
      pend: 'A definir com o ISG: os canais de contato de cada tipo de dúvida.' },
  ];

  window.PAGES_RENDER = window.PAGES_RENDER || {};
  window.PAGES_RENDER['sobre-os-dados'] = function (state) {
    const sec = state.params.sec;
    setTimeout(() => { const el = sec && document.getElementById('sec-' + sec); if (el) el.scrollIntoView({ block: 'start' }); }, 30);
    const linkBtns = (ls) => (ls && ls.length ? `<div class="faq-links">${ls.map(([l, h]) => `<a class="btn btn-ghost" href="${h}">${l}${icon('arrow--right')}</a>`).join('')}</div>` : '');
    return `
      <div class="faq-wrap">
        <div class="page-q"><h1>Sobre os dados</h1><p>O que significa cada número e até onde dá para confiar nele.</p></div>
        <article class="card faq has-note">${note('M14')}
          ${SECOES.map((x) => `<section class="faq-sec ${sec === x.id ? 'focus' : ''} ${x.viz ? 'has-fig' : ''}" id="sec-${x.id}">
            <div class="faq-txt">
              <h2><span class="faq-ic">${icon(x.icon, 'icon-20')}</span>${x.t}${x.tag ? tag(x.tag) : ''}</h2>
              ${x.p ? x.p.map((t) => `<p>${t}</p>`).join('') : ''}
              ${x.dl ? `<dl class="gloss">${x.dl.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>` : ''}
              ${x.cards ? `<div class="faq-help">${x.cards.map(([ic, a, b]) => `<div>${icon(ic === 'locked' ? 'warning--alt' : ic, 'icon-20')}<b>${a}</b><span>${b}</span></div>`).join('')}</div>` : ''}
              ${x.p2 ? `<p>${x.p2}</p>` : ''}
              ${x.ex ? `<p class="faq-ex">${x.ex}</p>` : ''}
              ${x.pend ? `<p class="faq-note">${icon('warning--alt')}<span>${x.pend}</span></p>` : ''}
              ${linkBtns(x.links)}
            </div>
            ${x.viz ? `<div class="faq-aside">${x.viz()}</div>` : ''}
          </section>`).join('')}
        </article>
      </div>`;
  };

  /* ---------- P8 Contexto da escola (fase 2) ---------- */
  const BLOCOS = [
    ['IDEB por ano', 'novo', 'Série da escola. Hoje vem de Excel da M&P.'],
    ['SAEB e avaliações estaduais', 'novo', 'SARESP e outras, ou um indicador equivalente. Fonte ainda não definida.'],
    ['NSE / INSE', 'parcial', 'Recorte socioeconômico usado pelo Sonho Grande. Tabela ainda não vista.'],
    ['Matrículas e ocupação', 'novo', 'Dado mensal. Planilha da Expansão e Matrículas.'],
    ['Tipo de oferta e porte', 'parcial', 'Técnico, propedêutico ou ambos. Os marcadores de etapa já existem.'],
    ['Projetos do Sonho Grande', 'novo', 'Qual apoio a escola recebeu no período. Piloto de recomposição em MG.'],
    ['Aprendizagem e fluxo', 'novo', 'Proficiência, aprovação e abandono. Citado uma vez nas entrevistas: hipótese.'],
  ];

  window.PAGES_RENDER['contexto-escola'] = function (state) {
    const inep = state.params.inep || (state.f.escola && state.f.escola[0]) || DATA.ESCOLAS[0].inep;
    const s = DATA.ESCOLAS.find((x) => x.inep === inep) || DATA.ESCOLAS[0];
    const d = DATA.compute({ ...state.f, uf: [s.uf], regional: [s.regional], municipio: [s.municipio], escola: [s.inep] });
    return `
      <div class="page-q"><button class="btn btn-ghost" onclick="history.back()">${icon('arrow--right', 'flip')}Voltar</button>
        <h1>O que mais explica esta escola?</h1><p>Fontes externas e internas que hoje vivem em Excel, reunidas atrás de uma escola.</p></div>
      <div class="school-band has-note">${note('M15')}${icon('building', 'icon-24')}
        <div><b>${esc(s.nome)}</b><span class="muted">INEP ${s.inep} · Regional ${esc(s.regional)} · ${esc(s.municipio)} (${s.uf}) · ${s.carga} · ${s.modalidade} · implantada em ${s.implantacao}</span></div>
        <span class="phase-tag">Fase 2 · só entra quando o dado entrar no lake</span></div>
      <div class="grid row-gap">
        <section class="card span-3">
          <div class="card-hd"><h2 class="ttl">Resultado PADI na escola</h2><span class="spacer"></span>${tag('lake')}</div>
          <div class="kpi-row"><div class="kpi num">${f1(d.nota)}</div><div class="deltas">${UI.delta(d.nota, d.ant, 'vs ' + (d.ano - 1), {})}${UI.delta(d.nota, d.brasil, 'vs Brasil')}</div></div>
          ${scaleBar(d.nota, d.brasil)}
          <div class="mini-axes">${d.eixos.map((e) => `<div><span>${esc(e.nome)}</span><b class="num">${f1(e.nota)}</b></div>`).join('')}</div>
        </section>
        ${BLOCOS.map(([t, k, desc]) => `<section class="card span-3 ph-block">
          <div class="card-hd"><h2 class="ttl">${t}</h2><span class="spacer"></span><span class="phase-tag ${k}">${k === 'novo' ? 'Dado novo' : 'Parcial'}</span></div>
          <p class="reading">${desc}</p><div class="ph-area">${icon('view--off', 'icon-24')}<span>Gráfico ou tabela quando o dado existir</span></div>
        </section>`).join('')}
        <section class="card span-12 ph-block">
          <div class="card-hd"><h2 class="ttl">Nota PADI × IDEB das escolas do recorte</h2><span class="spacer"></span><span class="phase-tag novo">Dado novo</span></div>
          <div class="ph-area tall">${icon('view--off', 'icon-24')}<span>Dispersão (visual nativo do Power BI): IDEB no eixo horizontal, nota PADI no vertical, tamanho pelo número de matrículas e esta escola destacada.</span></div>
        </section>
      </div>`;
  };
})();
