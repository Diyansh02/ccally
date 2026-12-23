// Turns the company reports Finnhub hands out (the same 10-K and 10-Q filings the SEC has) into the shape the calculator reads. Same file in DCFella and CCAlly.
// They are asked for with the reader's own key, one company at a time, in the reader's own browser. Nothing is stored in the site's files.
const day = s => String(s || '').slice(0, 10), away = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5 + 1;
const bare = c => String(c).replace(/^us-gaap[_:]/, ''), ours = c => /^us-gaap[_:]/.test(c) || !/[_:]/.test(c), amount = r => typeof r.value === 'number' && isFinite(r.value);
const SUBTOTAL = /^Cash\w*And\w*(Investments|Securities)$|^LiabilitiesCurrent$/; // sums of other lines, which must not be counted again
const PROFIT = ['ProfitLoss', 'NetIncomeLoss'];

// quarterly and annual are Finnhub's lists of reports, about is its short company profile
export function toFacts(quarterly, annual, about = {}) {
  const gaap = {}, dei = {}, pages = {}, seen = new Set(), all = [...(annual || []), ...(quarterly || [])].filter(r => /^10-[KQ]T?(\/A)?$/.test(r.form) && r.report && r.endDate && !seen.has(r.accessNumber) && seen.add(r.accessNumber)); if (!all.length) return null;
  all.sort((a, b) => day(a.endDate) < day(b.endDate) ? -1 : day(a.endDate) > day(b.endDate) ? 1 : day(a.filedDate) < day(b.filedDate) ? -1 : 1);
  // units come as usd, u_usd, unit_standard_usd_4ggb and so on
  const put = (r, row, start) => { if (!ours(row.concept) || !amount(row)) return; const money = /usd/i.test(row.unit), count = /share/i.test(row.unit), unit = money && !count ? 'USD' : count && !money ? 'shares' : ''; if (!unit) return; ((gaap[bare(row.concept)] ||= { units: {} }).units[unit] ||= []).push({ ...(start ? { start } : {}), end: day(r.endDate), val: row.value, accn: r.accessNumber, form: r.form.replace('T', ''), filed: day(r.filedDate), fp: /^10-K/.test(r.form) ? 'FY' : `Q${r.quarter}` }); };
  for (const r of all) {
    const { bs = [], ic = [], cf = [] } = r.report, start = day(r.startDate), find = (rows, t) => rows.find(x => bare(x.concept) === t && amount(x))?.value;
    // The cash flow statement always runs from the start of the year. The income statement does too if both show the same profit. If not, it covers only the quarter, and is left out.
    const whole = away(start, day(r.endDate)) < 100 || /^10-K/.test(r.form) || PROFIT.some(a => PROFIT.some(b => find(ic, a) != null && find(ic, a) === find(cf, b)));
    if (whole) for (const x of ic) put(r, x, start); for (const x of cf) put(r, x, start); for (const x of bs) put(r, x, '');
  }
  const last = all.at(-1), end = day(last.endDate), rows = (list, back) => list.map(x => ({ tag: bare(x.concept), label: (SUBTOTAL.test(bare(x.concept)) ? 'Total ' : '') + String(x.label || ''), vals: [amount(x) ? x.value / 1e6 : null, back ? (v => v == null ? null : v / 1e6)(back.report.cf?.find(y => y.concept === x.concept)?.value) : null] }));
  const page = (r, list, back) => ({ months: Math.round(away(day(r.startDate), day(r.endDate)) / 30.4), ends: [day(r.endDate), back ? day(back.endDate) : ''], form: r.form, filed: day(r.filedDate), url: '', rows: rows(list || [], back) });
  const before = all.filter(r => Math.abs(away(day(r.endDate), end) - 366) < 12).at(-1), year = all.filter(r => /^10-K/.test(r.form)).at(-1);
  pages.cash = page(last, last.report.cf, before); pages.balance = page(last, last.report.bs); if (year && year !== last) pages.year = page(year, year.report.cf);
  // Now and then a debt here is wrong. It can't be right if it and the other lines come to more than everything owed.
  const b = t => { const x = (last.report.bs || []).find(x => bare(x.concept) === t && amount(x)); return x ? x.value : 0; }, far = Math.max(b('LongTermDebtNoncurrent'), b('LongTermDebtAndCapitalLeaseObligations'), b('LongTermDebt')), owed = b('Liabilities') || (b('LiabilitiesAndStockholdersEquity') - (b('StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest') || b('StockholdersEquity'))), oddDebt = owed > 0 && far + b('LiabilitiesCurrent') > owed * 1.01;
  const now = new Date().toISOString().slice(0, 10), tell = (tag, unit, val) => { if (val > 0) dei[tag] = { units: { [unit]: [{ end: now, val, accn: last.accessNumber, form: '10-K', filed: day(last.filedDate) }] } }; };
  tell('EntityCommonStockSharesOutstanding', 'shares', about.shareOutstanding * 1e6); if (about.currency === 'USD') tell('EntityPublicFloat', 'USD', about.marketCapitalization * 1e6);
  // Finnhub's own share count stands in when the report's data has no diluted one
  const D = 'WeightedAverageNumberOfDilutedSharesOutstanding', rough = !gaap[D]?.units.shares?.some(e => e.end === end) && !gaap.WeightedAverageNumberOfShareOutstandingBasicAndDiluted?.units.shares?.some(e => e.end === end) && about.shareOutstanding > 0;
  if (rough) { gaap[D] = { units: { shares: [{ start: day(last.startDate), end, val: about.shareOutstanding * 1e6, accn: last.accessNumber, form: last.form, filed: day(last.filedDate) }] } }; delete dei.EntityCommonStockSharesOutstanding; }
  return { facts: { cik: Number(last.cik), facts: { 'us-gaap': gaap, dei } }, pages, cik: Number(last.cik), name: about.name || '', oddDebt, rough, sold: [...(last.report.ic || []), ...(last.report.cf || [])].some(x => /IncomeLossFromDiscontinuedOperation/.test(x.concept) && !/PerShare|Per\w+Share/.test(x.concept) && x.value) };
}

export const SAY = {
  debt: 'Finnhub’s copy of the balance sheet doesn’t add up, so I left this blank. Take total debt minus cash from the report.',
  sold: 'The company sold or closed part of its business, and last year’s numbers may still include it. Compare this with the report.',
  shares: rough => rough ? 'This is Finnhub’s latest count of the company’s shares. It leaves out shares that options could add, so compare it with the report.' : 'This uses Finnhub’s latest count of the company’s shares. Compare it with the report.',
};
