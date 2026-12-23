// The PDF: page one is CCA_Template.pdf, redrawn from its own measurements. The pages after it say where each number came from.
// The template is set in Calibri, which can't be shipped with the site, so Helvetica stands in at a size that fits the same columns.
import { INPUTS, MULTS, MAX_ROWS, solveTable, show, has, fileBase } from './cca.js';

const NAVY = [23, 58, 106], GREY = [237, 237, 237], GOLD = [232, 154, 45], YELLOW = [255, 255, 0], BLUE = [0, 0, 255], RED = [255, 0, 0], BLACK = [0, 0, 0], WHITE = [255, 255, 255], SOFT = [102, 102, 102];
const L = 22.08, WIDE = 742.68, KEYS = ['name', 'price', 'shares', 'mcap', 'netDebt', 'ev', 'sales', 'ebitda', 'ebit', 'earn', 'evSales', 'evEbitda', 'evEbit', 'pe'];
const EDGE = [22.08, 139.82, 184, 238, 292, 336, 390, 439, 487, 536, 585, 631, 679, 723, 764.76]; // column edges, in points
// Helvetica in a PDF only knows Western letters.
const latin = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e×÷•$]/g, '?');

let loading = null;
// The PDF library is 420 KB and most visits never export, so it is fetched the first time it's wanted.
export function loadPdf() {
  return loading ??= window.jspdf ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/jspdf.umd.min.js'; s.onload = ok;
    s.onerror = () => { loading = null; s.remove(); no(new Error('The PDF maker didn’t load. Check your connection, then try again.')); }; document.head.append(s);
  });
}

export function buildPdf(cos, heads, notes, sources) {
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' }), t = solveTable(cos), base = fileBase(cos[0]);
  doc.setProperties({ title: base, creator: 'CCAlly' });
  const box = (x, y, w, h, c) => { doc.setFillColor(...c); doc.rect(x, y, w, h, 'F'); };
  const fit = (s, w) => { s = latin(s); if (doc.getTextWidth(s) <= w) return s; while (s && doc.getTextWidth(s + '...') > w) s = s.slice(0, -1); return s + '...'; };
  const text = (s, x, y, { size = 8.7, bold, it, color = BLACK, align = 'left', max } = {}) => { doc.setFont('helvetica', bold ? 'bold' : it ? 'italic' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color); doc.text(max ? fit(s, max) : latin(s), x, y, { align }); };

  const rowH = 18.36, bodyTop = 125.2, rows = Math.min(MAX_ROWS, cos.length), body = Math.max(197.7, rows * rowH + 6), foot = bodyTop + body;
  box(L, 29.28, WIDE, 20.28, NAVY); text('Comparable Company Analysis', 23.64, 43, { size: 10.4, bold: 1, color: WHITE });
  box(L, 49.56, WIDE, foot - 49.56 + 150.4, GREY); box(EDGE[1], 62.1, L + WIDE - EDGE[1], 18.6, NAVY); box(L, 80.6, WIDE, 32.1, NAVY);
  [['Market Data', 1, 6], ['Financial Data', 6, 10], ['Valuation', 10, 14]].forEach(([s, a, b]) => text(s, (EDGE[a] + EDGE[b]) / 2, 74.2, { size: 7.4, bold: 1, color: WHITE, align: 'center' }));
  KEYS.forEach((k, i) => { if (!i) return text('Company Name', 23.64, 99.3, { size: 7.2, bold: 1, color: WHITE }); const x = (EDGE[i] + EDGE[i + 1]) / 2; text(heads[k][0], x, 94.1, { size: 7.2, bold: 1, color: WHITE, align: 'center' }); text(heads[k][1], x, 104.4, { size: 7.2, bold: 1, color: WHITE, align: 'center' }); });
  cos.slice(0, rows).forEach((c, r) => {
    const y = bodyTop + r * rowH; if (!r) box(L, y, WIDE, 18.6, YELLOW);
    let size = 8.7; doc.setFont('helvetica', 'normal'); for (; size > 6.6; size -= 0.3) { doc.setFontSize(size); if (doc.getTextWidth(latin(c.name)) <= EDGE[1] - 27) break; }
    text(c.name, 23.64, y + 12.4, { size, color: BLUE, max: EDGE[1] - 27 });
    KEYS.slice(1).forEach((k, i) => { const mine = INPUTS.includes(k), v = mine ? c.v[k] : t.rows[r][k]; if (v == null) return; text(show(k, v), EDGE[i + 2] - (v < 0 && !MULTS.includes(k) ? 3.2 : 5.6), y + 12.4, { align: 'right', color: has(v) && v < 0 && !MULTS.includes(k) ? RED : mine ? BLUE : BLACK }); });
  });
  box(L, foot, WIDE, 37.08, GOLD);
  [['Average', t.avg], ['Median', t.med]].forEach(([n, o], q) => { const y = foot + 12.9 + q * 18.5; text(n, 23.64, y, { bold: 1 }); MULTS.forEach((k, i) => { if (o[k] != null) text(show(k, o[k]), EDGE[i + 11] - 5.6, y, { bold: 1, align: 'right' }); }); });
  text('Notes:', 23.64, foot + 71.5, { bold: 1 }); notes.forEach(([s, it], q) => text('• ' + s, 23.64, foot + 84.4 + q * 12.6, { it, color: SOFT }));

  // sources
  const C = [[24, 118], [146, 62], [272, 0], [284, 84], [372, 104], [480, 56], [540, 66], [610, 156]], H = ['Company', 'Number', 'Value', 'Source', 'Period', 'Date', 'Status', 'Note'];
  let y = 999, page = 0;
  const head = () => { doc.addPage('letter', 'landscape'); page++; text(page > 1 ? 'Where every number came from, continued' : 'Where every number came from', 24, 40, { size: 13, bold: 1, color: NAVY }); text('$ millions, except price. Shares in millions. Average and Median leave the highlighted company out. For learning, not investment advice.', 24, 53, { size: 7.6, color: SOFT }); box(L, 62, WIDE, 16, NAVY); H.forEach((h, i) => text(h, C[i][0], 72.8, { size: 7.4, bold: 1, color: WHITE, align: i === 2 ? 'right' : 'left' })); y = 90; };
  sources.forEach((s, q) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2);
    const lines = doc.splitTextToSize(latin(s.note), C[7][1]).slice(0, 5), h = Math.max(11.5, lines.length * 8.6 + 3); if (y + h > 588) head();
    if (q % INPUTS.length === 0) { doc.setDrawColor(...NAVY); doc.setLineWidth(0.4); doc.line(L, y - 8, L + WIDE, y - 8); }
    const o = { size: 7.2 }; if (q % INPUTS.length === 0 || y === 90) text(s.co, C[0][0], y, { ...o, bold: 1, max: C[0][1] }); text(s.item, C[1][0], y, o); text(s.v == null ? '' : show(s.k, s.v), C[2][0], y, { ...o, align: 'right' });
    text(s.from, C[3][0], y, { ...o, max: C[3][1], color: s.url ? [31, 85, 165] : BLACK }); if (s.url) doc.link(C[3][0], y - 7, C[3][1], 9, { url: s.url });
    text(s.period, C[4][0], y, { ...o, max: C[4][1] }); text(s.date, C[5][0], y, o); text(s.state, C[6][0], y, { ...o, bold: /Check|Missing/.test(s.state), color: /Check|Missing/.test(s.state) ? [183, 62, 28] : BLACK, max: C[6][1] }); lines.forEach((l, n) => text(l, C[7][0], y + n * 8.6, { ...o, color: SOFT }));
    y += h;
  });
  return { doc, name: base + '.pdf' };
}
export async function exportTemplatePdf(...a) { await loadPdf(); const { doc, name } = buildPdf(...a); doc.save(name); return name; }
