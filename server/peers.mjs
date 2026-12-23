// Peer ideas from SEC data: competitors a company names in its own 10-K, then companies in the same industry closest in sales. Pure functions, no network.
import zlib from 'node:zlib';

const decode = s => s.replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z]+;/gi, ' ');
export const htmlText = h => decode(h.replace(/<ix:header[\s\S]*?<\/ix:header>/gi, '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|div|tr|li|h\d|table)>|<br[^>]*>/gi, '\n').replace(/<\/td>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/[ \t\u00a0]+/g, ' ')
  .replace(/\n\s*(\d{1,3}|table of contents)\s*(?=\n)/gi, '\n').replace(/\s*\n\s*/g, '\n'); // page numbers can cut a sentence in two

const LEGAL = /[,.]?\s+(incorporated|inc|corporation|corp|company|co|limited|ltd|llc|plc|lp|nv|n\.v|sa|s\.a|ag|se|ab|asa|holdings?|group|holding|the|class [a-c]|adr)\.?$/i, EXTRA = /\s+(technologies|technology|labs|laboratories|systems|international|semiconductor|semiconductors|software|networks|entertainment|industries|enterprises|brands|platforms|stores|motors?|pharmaceuticals|therapeutics)$/i;
const strip = (s, re) => { let o; do { o = s; s = s.replace(re, '').trim(); } while (s !== o && s); return s; };
const norm = s => s.toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9&]+/g, ' ').trim();

// name → company, for the full name without "Inc." and for its short form where only one company has it
export function nameIndex(list) {
  const full = new Map(), short = new Map(), seen = new Set();
  for (const c of list) { if (seen.has(c.cik)) continue; seen.add(c.cik); const a = norm(strip(c.name, LEGAL)); if (a.length < 3) continue; if (!full.has(a)) full.set(a, c); const b = norm(strip(strip(c.name, LEGAL), EXTRA)); if (b !== a && b.length > 3) short.set(b, short.has(b) ? null : c); }
  return { full, short };
}
const CUE = /\b(?:competitors?|competition|compet(?:e|es|ing))\b(?!’|')[^\n.]{0,160}?\b(?:includ(?:e|es|ing)|such as|are|from|with|against|like)\b/gi;
// Only names that stand in a sentence about competitors count. A name that is also an ordinary word in this report (Target, Block) needs "Inc." or the like after it.
export function namedCompetitors(text, index, selfCik) {
  const found = new Map(), lower = norm(text); // a short form (“Marvell”) counts only if the report also gives the full name
  for (const m of text.matchAll(CUE)) {
    let s = text.slice(m.index, m.index + m[0].length + 900); const end = /(?<!\b(?:Inc|Ltd|Corp|Co|LLC|L\.P|N\.V|S\.A|U\.S|No|St|Mr|Dr|vs|[A-Z]))\.\s+(?=[A-Z•])/.exec(s.slice(m[0].length)); if (end) s = s.slice(0, m[0].length + end.index);
    const w = [...s.replace(/\n/g, ' ').matchAll(/[A-Za-z0-9&][\w&’'.-]*/g)].map(x => ({ t: x[0].replace(/[.’'-]+$/, ''), i: x.index }));
    for (let i = 0; i < w.length; i++) { if (!/^[A-Z0-9]/.test(w[i].t)) continue;
      for (let n = Math.min(5, w.length - i); n; n--) {
        const run = w.slice(i, i + n); if (!/^[A-Z0-9]/.test(run.at(-1).t)) continue; const key = norm(run.map(x => x.t).join(' ')), whole = index.full.get(key), c = whole || index.short.get(key); if (!c) continue;
        const marked = /^(inc|corp|corporation|ltd|limited|plc|co|company|llc|n\.v|ag|holdings?|group)$/i.test(w[i + n]?.t || ''), plain = n === 1 && !marked && (new RegExp(`\\b${key.replace(/[^a-z0-9 ]/g, '\\$&')}\\b`).test(text) || key.length < 4) || (!whole && !marked && !lower.includes(norm(strip(c.name, LEGAL))));
        if (!plain && c.cik !== selfCik) found.set(c.cik, { c, n: (found.get(c.cik)?.n || 0) + 1 }); if (!plain) { i += n - 1; break; }
      } }
  }
  return [...found.values()].map(x => x.c);
}

// SEC's quarterly data set is a zip. These read its list of filers without downloading the other 60 MB.
export function zipEntry(tail, size, name) {
  const e = tail.lastIndexOf('PK\x05\x06', undefined, 'latin1'); if (e < 0) return null; let p = tail.readUInt32LE(e + 16) - (size - tail.length); if (p < 0) return null;
  while (p + 46 < tail.length && tail.readUInt32LE(p) === 0x02014b50) { const packed = tail.readUInt32LE(p + 20), n = tail.readUInt16LE(p + 28), x = tail.readUInt16LE(p + 30), m = tail.readUInt16LE(p + 32); if (tail.toString('utf8', p + 46, p + 46 + n) === name) return { packed, at: tail.readUInt32LE(p + 42) }; p += 46 + n + x + m; } return null;
}
export function unpack(buf, packed) { const s = 30 + buf.readUInt16LE(26) + buf.readUInt16LE(28); return (buf.readUInt16LE(8) ? zlib.inflateRawSync(buf.subarray(s, s + packed)) : buf.subarray(s, s + packed)).toString('utf8'); }
export function industries(tsv) { const [h, ...rows] = tsv.split('\n'), H = h.split('\t'), a = H.indexOf('cik'), b = H.indexOf('sic'), out = {}; for (const r of rows) { const f = r.split('\t'); if (f[b]) out[f[a]] = f[b]; } return out; }

// same industry code, closest in yearly sales (as a ratio, so half and double are equally far)
export function closest(cik, sic, codes, sales, list, skip, n = 8) {
  const mine = sales[cik]; if (!mine || !sic) return [];
  const seen = new Set([cik, ...skip]), out = []; for (const c of list) { if (seen.has(c.cik) || codes[c.cik] !== String(sic) || !(sales[c.cik] > 0)) continue; seen.add(c.cik); out.push({ ...c, sales: sales[c.cik], far: Math.abs(Math.log(sales[c.cik] / mine)) }); }
  return out.filter(c => c.far < Math.log(5)).sort((a, b) => a.far - b.far).slice(0, n);
}
