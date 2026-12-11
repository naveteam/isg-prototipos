/* Planilha Excel 2003 XML (SpreadsheetML, .xls) do relatório. Funções puras: não tocam no DOM, rodam também em node.
   SIMULAÇÃO FICTÍCIA: a planilha real, a amostra, o modo auditável e as fórmulas dependem de confirmação do time técnico. */
(function () {
  const E = window.ENGINE;
  const LINHAS = 30; // linhas fictícias por aba de dados

  const xe = (v) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const sty = (id) => (id ? ` ss:StyleID="${id}"` : '');
  const cell = (v, st) => (typeof v === 'number' && isFinite(v)
    ? `<Cell${sty(st)}><Data ss:Type="Number">${v}</Data></Cell>`
    : `<Cell${sty(st)}><Data ss:Type="String">${xe(v)}</Data></Cell>`);
  const fcell = (f, st) => `<Cell${sty(st)} ss:Formula="${xe(f)}"></Cell>`;
  const row = (cells) => `<Row>${cells.join('')}</Row>`;
  const sheetName = (n) => String(n).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31);
  const widths = (arr) => arr.map((w) => `<Column ss:Width="${w}"/>`).join('');
  const sheet = (name, w, rows) => `<Worksheet ss:Name="${xe(sheetName(name))}"><Table>${widths(w)}${rows.join('')}</Table></Worksheet>`;
  const slug = (t) => E.norm(t).trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function lastVersion(r) { const v = r.versoes || []; return v[v.length - 1] || null; }

  function workbookXML(r, versao) {
    versao = versao || lastVersion(r) || { n: 1, geradoEm: r.geradoEm, bases: [], linhas: 0 };
    const s = Object.assign({}, r.spec, { auditavel: !!versao.auditavel });
    const col = E.columns(s);
    const seed = r.id + versao.geradoEm;
    const meta = { geradoEm: versao.geradoEm, versao: versao.n, bases: versao.bases, linhas: versao.linhas || col.rows, auditavel: s.auditavel };
    const auditoria = s.auditavel ? E.audit(s, seed) : null;
    const sheets = col.sheets.map((sh) => {
      if (sh.meta) {
        const rows = [row([cell('Sobre o relatório', 'tt')])];
        E.aboutRows(E.about(s, meta)).forEach((x) => {
          if (x.sec) rows.push(row([`<Cell ss:StyleID="sec" ss:MergeAcross="1"><Data ss:Type="String">${xe(x.sec)}</Data></Cell>`]));
          else rows.push(row([cell(x[0], 'k'), cell(x[1], 'v')]));
        });
        return sheet(sh.name, [190, 560], rows);
      }
      if (sh.origem) return sheet(sh.name, sh.cols.map(() => 130), [row(sh.cols.map((h) => cell(h, 'h')))].concat(auditoria.origem.rows.map((rw) => row(rw.map((v) => cell(v))))));
      if (sh.calculo) {
        const rows = [row(sh.cols.map((h) => cell(h, 'h')))].concat(auditoria.calculo.rows.map((rw) => row(rw.map((v) => (v && typeof v === 'object' ? fcell(v.f) : cell(v))))));
        rows.push(row([]), row([cell('Cada fórmula aponta para a aba “Dados de origem” e recalcula se os dados mudarem.', 'v')]));
        return sheet(sh.name, sh.cols.map(() => 140), rows);
      }
      const rows = [row(sh.cols.map((h) => cell(h, 'h')))].concat(E.sampleRows(s, sh, Math.min(LINHAS, Math.max(1, col.rows)), seed).map((rw) => row(rw.map((v) => cell(v)))));
      return sheet(sh.name, sh.cols.map(() => 110), rows);
    });
    return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:html="http://www.w3.org/TR/REC-html40">
<Styles>
<Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Bottom"/></Style>
<Style ss:ID="h"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#107C41" ss:Pattern="Solid"/></Style>
<Style ss:ID="tt"><Font ss:Bold="1" ss:Size="14"/></Style>
<Style ss:ID="sec"><Font ss:Bold="1"/><Interior ss:Color="#E3F1E8" ss:Pattern="Solid"/></Style>
<Style ss:ID="k"><Font ss:Bold="1"/><Alignment ss:Vertical="Top" ss:WrapText="1"/></Style>
<Style ss:ID="v"><Alignment ss:Vertical="Top" ss:WrapText="1"/></Style>
</Styles>
${sheets.join('\n')}
</Workbook>`;
  }
  /* Nome do arquivo: título do relatório, com -v2, -v3... a partir da segunda versão */
  function fileName(r, versao) {
    const n = (versao || lastVersion(r) || { n: 1 }).n;
    return `${slug(E.title(r.spec))}${n >= 2 ? '-v' + n : ''}.xls`;
  }

  window.XLS = { workbookXML, fileName, lastVersion, LINHAS };
})();
