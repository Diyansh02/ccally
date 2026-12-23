// A working .xlsx, written by hand to look like CCA_Template.pdf: blue inputs, black formulas. No library, no server.
import { INPUTS, MULTS, LABEL, MAX_ROWS, solveTable, has, fileBase } from './cca.js';
import { inMonths } from './world.js';

const NAVY = '173A6A', GREY = 'EDEDED', GOLD = 'E89A2D', YELLOW = 'FFFF00', BLUE = '0000FF', TOP = 6, LAST = TOP + MAX_ROWS - 1;
export const COL = { name: 'A', price: 'B', shares: 'C', mcap: 'D', netDebt: 'E', ev: 'F', sales: 'G', ebitda: 'H', ebit: 'I', earn: 'J', evSales: 'K', evEbitda: 'L', evEbit: 'M', pe: 'N' };
const NF = k => k === 'price' ? '#,##0.00' : MULTS.includes(k) ? '#,##0.0"x"' : '#,##0.0;[Red](#,##0.0)';
export const HEADS = { name: ['Company Name', ''], price: ['Price', '($/share)'], shares: ['Diluted', 'Shares (M)'], mcap: ['Market Cap', '($M)'], netDebt: ['Net Debt', '($M)'], ev: ['EV', '($M)'], sales: ['Sales', '($M)'], ebitda: ['EBITDA', '($M)'], ebit: ['EBIT', '($M)'], earn: ['Earnings', '($M)'], evSales: ['EV/Sales', 'X'], evEbitda: ['EV/EBITDA', 'X'], evEbit: ['EV/EBIT', 'X'], pe: ['P/E', 'X'] };
export const NOTES = [['Blue font = user inputs'], ['Black font = formulas'], ['Market Cap = Price × Diluted Shares', 1], ['EV = Market Cap + Net Debt', 1], ['P/E = Market Cap ÷ Earnings', 1], ['Multiples show only when the denominator is positive', 1]];

// One line per number: what it is, where it came from, and whether it still needs a look.
export const STATE = s => !s || s.flag === 'missing' ? 'Missing' : s.flag === 'check' ? 'Check' : s.kind === 'you' ? 'Typed by you' : s.kind === 'sample' ? 'Sample figure' : 'OK';
export const sourceRows = cos => cos.flatMap(c => INPUTS.map(k => { const s = c.src[k] || {}, v = c.v[k]; return { co: c.name, k, item: LABEL[k], v: has(v) ? v : null, from: s.label || '', period: inMonths(s.period), date: k === 'price' ? s.date || '' : inMonths(s.date), state: has(v) ? STATE(s) : 'Missing', note: k === 'price' ? s.note || '' : inMonths(s.note), url: s.url || '' }; }));

export function buildWorkbook(cos) {
  const t = solveTable(cos), d = {}, keys = Object.keys(COL), put = (ref, v, f, s = {}) => { d[ref] = { v, f, s }; };
  const band = (r, fill, a = 0, b = 13) => { for (let c = a; c <= b; c++) put(String.fromCharCode(65 + c) + r, null, null, { fill }); };
  for (let r = 1; r <= LAST + 11; r++) band(r, GREY);
  band(1, NAVY); put('A1', 'Comparable Company Analysis', null, { b: 1, sz: 13, color: 'FFFFFF', fill: NAVY });
  band(3, NAVY, 1); band(4, NAVY); [['B3', 'Market Data'], ['G3', 'Financial Data'], ['K3', 'Valuation']].forEach(([r, x]) => put(r, x, null, { b: 1, color: 'FFFFFF', fill: NAVY, al: 'center' }));
  keys.forEach(k => put(COL[k] + 4, HEADS[k].filter(Boolean).join('\n'), null, { b: 1, sz: 10, color: 'FFFFFF', fill: NAVY, wrap: 1, al: k === 'name' ? 'left' : 'center' }));
  // Every row carries its formulas, so a peer typed into an empty row works too.
  for (let i = 0; i < MAX_ROWS; i++) {
    const r = TOP + i, c = cos[i], fill = i ? GREY : YELLOW, q = t.rows[i] || {}, x = k => COL[k] + r, none = (...k) => `OR(${k.map(n => x(n) + '=""').join(',')})`;
    const out = (k, f) => put(x(k), q[k] ?? '', f, { nf: NF(k), fill, al: 'right' }), mult = (k, a, b) => out(k, `IF(${none(a, b)},"",IF(${x(b)}>0,${x(a)}/${x(b)},"NM"))`);
    put(x('name'), c ? c.name : null, null, { color: BLUE, fill });
    INPUTS.forEach(k => put(x(k), c && has(c.v[k]) ? c.v[k] : null, null, { nf: NF(k), color: BLUE, fill, al: 'right' }));
    out('mcap', `IF(${none('price', 'shares')},"",${x('price')}*${x('shares')})`); out('ev', `IF(${none('mcap', 'netDebt')},"",${x('mcap')}+${x('netDebt')})`);
    mult('evSales', 'ev', 'sales'); mult('evEbitda', 'ev', 'ebitda'); mult('evEbit', 'ev', 'ebit'); mult('pe', 'mcap', 'earn');
  }
  [['Average', 'AVERAGE', t.avg], ['Median', 'MEDIAN', t.med]].forEach(([n, fn, o], q) => { const r = LAST + 1 + q; band(r, GOLD); put('A' + r, n, null, { b: 1, fill: GOLD }); MULTS.forEach(k => { const g = `${COL[k]}${TOP + 1}:${COL[k]}${LAST}`; put(COL[k] + r, o[k] ?? '', `IF(COUNT(${g})>0,${fn}(${g}),IF(COUNTIF(${g},"NM")>0,"NM",""))`, { b: 1, nf: NF(k), fill: GOLD, al: 'right' }); }); });
  const n = LAST + 4; put('A' + n, 'Notes:', null, { b: 1, fill: GREY }); NOTES.forEach(([x, i], q) => put('A' + (n + 1 + q), '• ' + x, null, { i, color: '666666', fill: GREY }));
  const heights = { 1: 21, 2: 13, 3: 19, 4: 32, 5: 13 }; for (let r = TOP; r <= LAST + 2; r++) heights[r] = 18.6;
  const main = { name: 'Comps', cols: [27, 9.5, 10.5, 13, 11, 13, 10.5, 10.5, 10.5, 10.5, 10, 11, 10, 10], cells: d, heights, merges: ['B3:F3', 'G3:J3', 'K3:N3'] };

  const o = {}, H = ['Company', 'Number', 'Value', 'Source', 'Period', 'Filed or priced on', 'Status', 'Note', 'Link'], hs = { b: 1, color: 'FFFFFF', fill: NAVY };
  o.A1 = { v: 'Where every number came from', s: { b: 1, sz: 13, color: NAVY } }; o.A2 = { v: 'In $ millions, except price. Shares are in millions. Average and Median leave the highlighted company out. For learning, not investment advice.', s: { color: '666666' } }; H.forEach((h, c) => { o[String.fromCharCode(65 + c) + 4] = { v: h, s: hs }; });
  sourceRows(cos).forEach((w, q) => { const r = 5 + q, warn = w.state === 'Check' || w.state === 'Missing'; [w.co, w.item, w.v, w.from, w.period, w.date, w.state, w.note, w.url].forEach((x, c) => { o['ABCDEFGHI'[c] + r] = c === 2 && w.v != null ? { v: w.v, f: `Comps!${COL[w.k]}${TOP + Math.floor(q / INPUTS.length)}`, s: { nf: NF(w.k) } } : { v: x || null, s: warn && c === 6 ? { color: 'B73E1C', b: 1 } : {} }; }); });
  return [main, { name: 'Sources', cols: [26, 15, 13, 20, 26, 17, 17, 70, 60], cells: o, freeze: 4, tall: 1 }];
}

// ---------- the file itself ----------
const X = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function toXlsx(sheets) {
  const fonts = [], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], nfs = [], xfs = [];
  const idx = (list, v) => { const p = list.indexOf(v); return p >= 0 ? p : list.push(v) - 1; };
  const style = s => {
    const font = idx(fonts, `<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}<sz val="${s.sz || 11}"/><color rgb="FF${s.color || '000000'}"/><name val="Calibri"/><family val="2"/></font>`);
    const fill = s.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0, nf = s.nf ? 164 + idx(nfs, s.nf) : 0;
    return idx(xfs, `<xf numFmtId="${nf}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"${s.al ? ` horizontal="${s.al}"` : ''}${s.wrap ? ' wrapText="1"' : ''}/></xf>`);
  };
  style({});
  const xml = sheets.map((sh, q) => {
    const rows = {}; for (const [ref, c] of Object.entries(sh.cells)) { const [, col, row] = /^([A-Z]+)(\d+)$/.exec(ref); (rows[row] ||= []).push([col, ref, c]); }
    const cell = ([, ref, c]) => {
      const s = ` s="${style(c.s || {})}"`, f = c.f ? `<f>${X(c.f)}</f>` : '';
      if (c.v == null) return `<c r="${ref}"${s}/>`;
      if (typeof c.v === 'number') return isFinite(c.v) ? `<c r="${ref}"${s}>${f}<v>${c.v}</v></c>` : `<c r="${ref}"${s} t="e">${f}<v>#N/A</v></c>`;
      return f ? `<c r="${ref}"${s} t="str">${f}<v>${X(c.v)}</v></c>` : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${X(c.v)}</t></is></c>`;
    };
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0"${q ? '' : ' tabSelected="1"'} workbookViewId="0">${sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><cols>${sh.cols.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${Object.keys(rows).map(Number).sort((a, b) => a - b).map(r => `<row r="${r}"${sh.heights?.[r] ? ` ht="${sh.heights[r]}" customHeight="1"` : ''}>${rows[r].sort((a, b) => a[0] < b[0] ? -1 : 1).map(cell).join('')}</row>`).join('')}</sheetData>${sh.merges?.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="${sh.tall ? 0 : 1}"/></worksheet>`;
  });
  const NS = 'http://schemas.openxmlformats.org', head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const files = {
    '[Content_Types].xml': `${head}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, q) => `<Override PartName="/xl/worksheets/sheet${q + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${head}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${sheets.map((s, q) => `<sheet name="${s.name}" sheetId="${q + 1}" r:id="rId${q + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `${head}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, q) => `<Relationship Id="rId${q + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${q + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${head}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><numFmts count="${nfs.length}">${nfs.map((f, q) => `<numFmt numFmtId="${164 + q}" formatCode="${X(f)}"/>`).join('')}</numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
  xml.forEach((s, q) => { files[`xl/worksheets/sheet${q + 1}.xml`] = s; });
  return zip(files);
}

// A plain ZIP with nothing compressed. Small enough not to matter, and every spreadsheet app reads it.
function zip(files) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0, dirSize = 0;
  for (const [name, text] of Object.entries(files)) {
    const nm = enc.encode(name), data = enc.encode(text), sum = crc(data);
    const rec = (sig, extra) => { const h = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let p = 0; const w2 = v => { h.setUint16(p, v, true); p += 2; }, w4 = v => { h.setUint32(p, v, true); p += 4; }; w4(sig); if (extra) w2(20); w2(20); w2(0x0800); w2(0); w2(time); w2(date); w4(sum); w4(data.length); w4(data.length); w2(nm.length); w2(0); if (extra) { w2(0); w2(0); w2(0); w4(0); w4(at); } return new Uint8Array(h.buffer); };
    const cd = rec(0x02014b50, true); dir.push(cd, nm); dirSize += cd.length + nm.length;
    const lh = rec(0x04034b50); parts.push(lh, nm, data); at += lh.length + nm.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22)), count = Object.keys(files).length; end.setUint32(0, 0x06054b50, true); end.setUint16(8, count, true); end.setUint16(10, count, true); end.setUint32(12, dirSize, true); end.setUint32(16, at, true);
  const all = [...parts, ...dir, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0; for (const b of all) { out.set(b, p); p += b.length; } return out;
}

export function exportXlsx(cos) {
  const base = fileBase(cos[0]), url = URL.createObjectURL(new Blob([toXlsx(buildWorkbook(cos))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = `${base}.xlsx`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  return `${base}.xlsx`;
}
