// Turns SEC companyfacts into the seven inputs of a comps table. Pure: no network, no clock except `today`.
// The rule everywhere: a number must belong to the company's latest balance date, or it is left out and flagged.
const day = s => Date.parse(s + 'T00:00:00Z') / 864e5, span = e => day(e.end) - day(e.start) + 1;
const FORM = /^(10-K|10-Q|10-KT|10-QT|20-F|40-F)(\/A)?$/;
const M = 1e6;

const REVENUE = ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'];
const EARN = ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'];
const EBIT = ['OperatingIncomeLoss'];
const PRETAX = ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'];
const INTEREST = ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt'];
const DA = ['DepreciationDepletionAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'DepreciationAndAmortization'];
const DEP = ['Depreciation'];
const AMORT = ['AmortizationOfIntangibleAssets', 'AdjustmentForAmortization'];
const DA_LINES = [...DA, 'OtherDepreciationAndAmortization', ...DEP, ...AMORT, 'CapitalizedComputerSoftwareAmortization1', 'DepreciationNonproduction', 'FinanceLeaseRightOfUseAssetAmortization'];
const CUSTOM = /amorti|depreci/i, NOT_DA = /debt|discount|premium|issuance|financing|operating lease|right.of.use|compensation|deferred|contract|bond|securit|investment|accretion|tax|note/i;
const LOAN = /debt|borrow|notes? payable|\bloans?\b|convertible|credit facilit|credit line|bonds?\b|commercial paper|senior notes/i;
const CASH = ['CashAndCashEquivalentsAtCarryingValue', 'Cash'];
const LIQUID = /marketable|short.term (invest|securit)|certificates? of deposit|time deposits?|treasury (bills?|securit)|available.for.sale/i, NOT_LIQUID = /\btotal\b|non.?marketable|restricted|receivable|inventor|long.term/i;
const INVEST = ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent', 'AvailableForSaleSecuritiesCurrent'];
const LONG = ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'ConvertibleLongTermNotesPayable', 'ConvertibleDebtNoncurrent', 'SeniorLongTermNotes', 'LongTermNotesPayable'];
const SHORT_ALL = ['DebtCurrent'], SHORT_LT = ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'ConvertibleDebtCurrent', 'ConvertibleNotesPayableCurrent', 'NotesPayableCurrent'], SHORT_X = ['ShortTermBorrowings', 'CommercialPaper'];
const words = tag => tag.replace(/([a-z])([A-Z])/g, '$1 $2');

export const filingUrl = (cik, accn) => `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${String(accn).replace(/-/g, '')}/`;

export function reader(facts) {
  const cache = {};
  const list = (tag, unit = 'USD', ns = 'us-gaap') => cache[ns + tag + unit] ||= (() => {
    const best = new Map(); // the same period is repeated in later filings: keep the newest wording of it
    for (const e of facts.facts?.[ns]?.[tag]?.units?.[unit] || []) { if (!FORM.test(e.form)) continue; const k = (e.start || '') + e.end, o = best.get(k); if (!o || e.filed > o.filed) best.set(k, e); }
    return [...best.values()].sort((a, b) => a.end < b.end ? -1 : 1);
  })();
  const part = (label, e, sign = 1, div = M) => ({ label, v: sign * e.val / div, start: e.start, end: e.end, form: e.form, filed: e.filed, url: filingUrl(facts.cik, e.accn) });

  // last twelve months = last fiscal year + this year to date - the same stretch of last year
  function ltm(tag, ref, also = []) {
    const have = new Set(list(tag).map(e => (e.start || '') + e.end)), all = [...list(tag), ...also.flatMap(t => list(t).filter(e => !have.has((e.start || '') + e.end)))].sort((a, b) => a.end < b.end ? -1 : 1).filter(e => e.start), year = all.filter(e => span(e) >= 340 && span(e) <= 385 && e.end <= ref).at(-1);
    if (!all.length) return { tag, why: 'not reported' };
    if (!year) return { tag, why: 'no full year to start from' };
    if (year.end === ref) return { tag, v: year.val / M, parts: [part('Full year', year)] };
    if (day(ref) - day(year.end) > 380) return { tag, why: `last full year ended ${year.end}`, last: year.end };
    const near = (a, b, n) => Math.abs(a - b) <= n;
    const now = all.filter(e => e.end === ref && near(day(e.start), day(year.end) + 1, 10) && span(e) < 340).at(-1);
    if (!now) return { tag, why: `nothing reported for the period to ${ref}`, last: all.at(-1).end };
    const then = all.filter(e => near(day(e.start), day(year.start), 10) && near(span(e), span(now), 10)).at(-1);
    if (!then) return { tag, why: 'the same part of last year is missing' };
    return { tag, v: (year.val + now.val - then.val) / M, parts: [part('Last full year', year), part('This year so far', now), part('Same part of last year', then, -1)] };
  }
  // two tags are one line of the report if they gave the same non-zero amount for the same period
  const twins = (tag, tags) => tags.filter(t => t !== tag && list(t).some(a => a.val && a.start && list(tag).some(b => b.start === a.start && b.end === a.end && b.val === a.val)));
  const at = (tag, ref) => { const e = list(tag).filter(x => !x.start && x.end === ref).at(-1); return e && { tag, v: e.val / M, e }; };
  const first = (tags, f) => { for (const t of tags) { const r = f(t); if (r && r.v != null) return r; } return null; };
  const lately = (tags, ref) => tags.some(t => list(t).some(e => !e.start && e.end < ref && day(ref) - day(e.end) < 400 && e.val));
  return { list, part, ltm, twins, at, first, lately };
}

const newest = parts => parts.reduce((a, p) => p.filed > a.filed ? p : a, parts[0]);
function source(parts, ref, extra = {}) {
  const n = newest(parts); return { kind: 'sec', label: `SEC ${n.form}`, date: n.filed, period: extra.period || `12 months to ${ref}`, url: n.url, parts, flag: '', note: '', ...extra };
}
const gap = note => ({ kind: 'sec', label: 'SEC EDGAR', date: '', flag: 'missing', note });

// the latest report (its balance date and filing number), and the last yearly one if that is a different report
export function latest(facts) {
  const all = ['Assets', 'StockholdersEquity', 'LiabilitiesAndStockholdersEquity'].flatMap(t => reader(facts).list(t).filter(x => !x.start)).sort((a, b) => a.end < b.end ? -1 : 1), e = all.at(-1); if (!e) return null;
  const raw = (facts.facts['us-gaap'].Assets?.units?.USD || []).filter(x => /^(10-K|20-F|40-F)$/.test(x.form) && x.end < e.end && x.fp === 'FY').sort((a, b) => a.end < b.end ? -1 : a.end > b.end ? 1 : a.filed < b.filed ? 1 : -1).at(-1); return { ref: e.end, accn: e.accn, form: e.form, filed: e.filed, year: /^10-Q/.test(e.form) ? raw?.accn : null };
}

// `pages.foreign` = a company from outside the US (scripts/foreign.mjs): one full report a year, amounts in `pages.cur`, and under international rules (`pages.ifrs`) rent agreements count as debt.
// `pages` = {cash, balance, year}: that report's own printed statements, and the cash flow statement of the last yearly report, when we could read them
export function fromFacts(facts, today = new Date().toISOString().slice(0, 10), pages = {}) {
  const R = reader(facts), v = {}, src = {}, put = (k, val, s) => { v[k] = val; src[k] = s; }, none = note => { for (const k of ['shares', 'netDebt', 'sales', 'ebitda', 'ebit', 'earn']) put(k, null, gap(note)); };
  const ends = ['Assets', 'StockholdersEquity', 'LiabilitiesAndStockholdersEquity'].flatMap(t => R.list(t).filter(e => !e.start).map(e => e.end)), ref = ends.sort().at(-1);
  if (!ref) { none(facts.facts?.['ifrs-full'] ? 'This company reports under IFRS, which I can’t read yet. Type the number from its report.' : 'The SEC has no US-dollar GAAP figures for this company. Type the number from its report.'); return { v, src, ref: null }; }
  const away = !!pages.foreign, $ = pages.cur && pages.cur !== 'USD' ? pages.cur + ' ' : '$', old = day(today) - day(ref) > (away ? 480 : 200) ? `The latest report I can find is for ${ref}. That is old. ` : '';
  const flag = (...n) => { const note = [old.trim(), ...n].filter(Boolean).join(' '); return { flag: note ? 'check' : '', note }; };
  const why = (tags, what) => { const t = tags.map(x => R.ltm(x, ref)).filter(x => x.why && x.why !== 'not reported').sort((a, b) => (b.last || '').localeCompare(a.last || ''))[0]; return `I can’t build the last twelve months of ${what} to ${ref}` + (t ? `: ${t.why}.` : ': the company uses no tag I know for it.') + ' Type it from the report.'; };

  // sales
  const rev = REVENUE.map(t => R.ltm(t, ref)).filter(r => r.v != null).sort((a, b) => b.v - a.v);
  if (rev.length) { const lo = rev.at(-1), odd = rev[0].v > lo.v * 1.01; put('sales', rev[0].v, source(rev[0].parts, ref, { tag: rev[0].tag, ...flag(odd && `The filing has two sales totals. I used the larger; the other is ${$}${lo.v.toFixed(1)}M.`) })); } else put('sales', null, gap(why(REVENUE, 'sales')));

  // earnings
  const ni = R.first(EARN, t => R.ltm(t, ref));
  if (ni) put('earn', ni.v, source(ni.parts, ref, { tag: ni.tag, ...flag(ni.tag === 'ProfitLoss' && (R.at('MinorityInterest', ref)?.v ? 'This is profit before other owners of its subsidiaries take their share.' : 'Taken from the “Profit or loss” line, because the usual net income line is not current.')) })); else put('earn', null, gap(why(EARN, 'earnings')));

  // EBIT
  let ebit = R.first(EBIT, t => R.ltm(t, ref)), built = '';
  if (!ebit) { const p = R.first(PRETAX, t => R.ltm(t, ref)), i = R.first(INTEREST, t => R.ltm(t, ref)); if (p && i) { ebit = { v: p.v + i.v, tag: `${p.tag}+${i.tag}`, parts: [...p.parts.map(x => ({ ...x, label: 'Pre-tax profit: ' + x.label.toLowerCase() })), ...i.parts.map(x => ({ ...x, label: 'Interest paid: ' + x.label.toLowerCase() }))] }; built = 'No operating profit line, so this is pre-tax profit plus interest.'; } }
  if (ebit) put('ebit', ebit.v, source(ebit.parts, ref, { tag: ebit.tag, ...flag(built) })); else put('ebit', null, gap(why(EBIT, 'operating profit')));

  // EBITDA = EBIT + depreciation and amortization, with the pieces kept in view
  const whole = R.first(DA, t => R.ltm(t, ref)), dep = R.first(DEP, t => R.ltm(t, ref)), am = R.first(AMORT, t => R.ltm(t, ref));
  let da = null, say = '', stuck = '';
  // twelve months of a line straight from the printed statements, for lines whose tag we can't follow
  const printed = r => {
    const C = pages.cash, Y = pages.year, val = (row, i) => row ? row.vals[i] ?? 0 : null, P = (label, v, end, pg) => ({ label, v, end, form: pg.form || 'report', filed: pg.filed || '', url: pg.url || '' }); if (C.ends[0] !== ref) return null;
    if (C.months === 12) return { v: val(r, 0), parts: [P('Full year', val(r, 0), ref, C)] };
    const y = Y?.months === 12 && (Y.rows.find(x => x.tag === r.tag) || Y.rows.find(x => x.label.toLowerCase() === r.label.toLowerCase())), k = Y?.ends[0] ? day(ref) - day(Y.ends[0]) : 0; if (!y || !C.ends[1] || Math.abs(k - C.months * 30.4) > 14 || Math.abs(day(ref) - day(C.ends[1]) - 365) > 10) return null;
    const a = val(y, 0), n = val(r, 0), t = val(r, 1); return { v: a + n - t, parts: [P('Last full year', a, Y.ends[0], Y), P('This year so far', n, ref, C), P('Same part of last year', -t, C.ends[1], C)] };
  };
  const seen = new Set(), isDA = r => DA_LINES.includes(r.tag) || (CUSTOM.test(r.label) && (/intangible/i.test(r.label) || !NOT_DA.test(r.label))), lines = (pages.cash?.rows || []).filter(r => isDA(r) && !seen.has(r.tag) && seen.add(r.tag));
  if (lines.some(r => DA_LINES.includes(r.tag)) || lines.length) { // the cash flow statement says which lines exist, so add exactly those
    const got = lines.map(r => { const t = R.ltm(r.tag, ref, R.twins(r.tag, DA_LINES)); return { ...r, r: t.v != null ? t : printed(r) || t }; }), bad = got.find(x => x.r.v == null), own = got.filter(x => !DA_LINES.includes(x.tag));
    if (bad) stuck = `The cash flow statement has a line called “${bad.label}”, but I can’t build its last twelve months: ${bad.r.why}. Without it EBITDA would be too low, so add it up from the report.`;
    else { const all = got.find(x => DA.includes(x.tag)), rest = got.filter(x => x !== all), sum = rest.reduce((a, x) => a + x.r.v, 0), use = all && rest.length > 1 && Math.abs(sum - all.r.v) < all.r.v * 0.005 ? [all] : got; da = { v: use.reduce((a, x) => a + x.r.v, 0), bits: use.map(x => [x.label, x.r]) }; if (own.length && use === got) say = `This includes “${own[0].label}”, a line the company names in its own way. Check that it belongs.`; }
  } else if (dep && am && (!whole || dep.v + am.v > whole.v * 1.05)) { da = { v: dep.v + am.v, bits: [['Depreciation', dep], ['Amortization', am]] }; say = whole ? 'Depreciation and amortization add up to more than the combined line, so I used the two separate lines.' : 'Depreciation and amortization are reported on separate lines. I added them.'; }
  else if (whole) { da = { v: whole.v, bits: [['Depreciation and amortization', whole]] }; if (am && am.v > 0) say = `The company also reports ${$}${am.v.toFixed(1)}M of amortization, and I couldn’t tell whether it is already in here. Check the cash flow statement.`; }
  if (ebit && da) {
    const parts = [...ebit.parts.map(p => ({ ...p, of: 'EBIT' })), ...da.bits.flatMap(([n, r]) => r.parts.map(p => ({ ...p, of: n })))];
    put('ebitda', ebit.v + da.v, source(parts, ref, { bridge: [['EBIT', ebit.v], ...da.bits.map(([n, r]) => [n, r.v])], ...flag(built, say) }));
  } else {
    const half = dep || am;
    put('ebitda', null, { ...gap(!ebit ? 'EBITDA starts from operating profit, which is missing.' : stuck ? stuck : half ? `I found ${dep ? 'depreciation' : 'amortization'} (${$}${half.v.toFixed(1)}M) but not ${dep ? 'amortization' : 'depreciation'} for the same twelve months, so EBITDA would be too low. Add it up from the cash flow statement.` : why([...DA, ...DEP, ...AMORT], 'depreciation and amortization')), bridge: ebit ? [['EBIT', ebit.v], ...(half ? [[dep ? 'Depreciation' : 'Amortization', half.v]] : [])] : undefined });
  }

  // diluted shares: the newest quarter's average, not a twelve-month figure
  const dil = R.list('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares').filter(e => e.start && e.end === ref).sort((a, b) => span(a) - span(b))[0], both = dil || R.list('WeightedAverageNumberOfShareOutstandingBasicAndDiluted', 'shares').filter(e => e.start && e.end === ref).sort((a, b) => span(a) - span(b))[0];
  const cover = R.list('EntityCommonStockSharesOutstanding', 'shares', 'dei').at(-1);
  if (both) {
    // Some filings tag this in thousands or millions by mistake. The full count on the same filing's cover proves it.
    const c = cover && cover.val / M, unit = c && both.val / M / c < 0.01 ? [1e3, 1e6].find(x => both.val * x / M / c > 0.8 && both.val * x / M / c < 1.35) : 1;
    const n = both.val * (unit || 1) / M, wrong = c ? n / c < 0.01 : n < 1, off = c && (n / c > 1.35 || n / c < 0.8);
    // A yearly report only gives the average over the whole year. The count on its cover is newer: use that, plus the extra shares options and the like could add.
    const plain = R.list('WeightedAverageNumberOfSharesOutstandingBasic', 'shares').find(e => e.start === both.start && e.end === both.end), late = cover && day(cover.end) - day(ref), extra = plain && unit === 1 ? (both.val - plain.val) / M : -1;
    const newer = !away && c && span(both) > 120 && extra >= 0 && late >= 0 && late < 150 && c / (plain.val / M) > 0.85 && c / (plain.val / M) < 1.15;
    if (newer) put('shares', c + extra, source([R.part('Shares on the report’s cover', cover), { ...R.part('Extra shares options could add', both), v: extra }], ref, { period: `counted ${cover.end}`, tag: 'EntityCommonStockSharesOutstanding', ...(ni && ni.v < 0 ? flag('The company made a loss, so the filing may leave some possible shares out.') : { note: 'The newest count, from the report’s cover, plus the extra shares options could add.' }) }));
    else if (wrong) put('shares', null, gap(`The filing gives ${both.val.toLocaleString('en-US')} diluted shares, which ${c ? `can’t be right next to the ${c.toFixed(1)}M on its cover` : 'looks far too few, so its units are probably wrong'}. Type it from the income statement.`));
    else put('shares', n, source([{ ...R.part('Average diluted shares', both), v: n }], ref, { period: `${Math.round(span(both) / 7)} weeks to ${ref}`, tag: 'WeightedAverageNumberOfDilutedSharesOutstanding', ...flag(unit > 1 && `The filing’s data gives this as ${both.val.toLocaleString('en-US')}. I read that as ${unit === 1e6 ? 'millions' : 'thousands'}, because its cover shows ${c.toFixed(1)}M shares.`, !away && span(both) > 120 && 'This is the average over the whole year, because the last quarter is not given on its own.', off && `The report’s cover shows ${c.toFixed(1)}M shares. A split or a second share class could explain the gap.`, ni && ni.v < 0 && 'The company made a loss, so the filing may leave some possible shares out.') }));
  } else put('shares', null, gap(`No diluted share count for the period to ${ref}. Type it from the income statement.` + (cover ? ` The cover page shows ${(cover.val / M).toFixed(1)}M basic shares.` : '')));

  // net debt = everything borrowed - cash and short-term investments, on the balance date
  const A = tags => R.first(tags, t => R.at(t, ref)), cash = A(CASH), inv = A(INVEST), long = A(LONG), total = R.at('LongTermDebt', ref), sAll = A(SHORT_ALL), sLt = A(SHORT_LT), sX = SHORT_X.map(t => R.at(t, ref)).filter(Boolean);
  const debt = []; if (long) { debt.push(['Long-term debt', long]); if (sAll) debt.push(['Debt due within a year', sAll]); else { if (sLt) debt.push(['Long-term debt due within a year', sLt]); if (sX[0]) debt.push(['Short-term borrowing', sX[0]]); } } else if (total) { debt.push(['Total long-term debt', total]); if (sX[0]) debt.push(['Short-term borrowing', sX[0]]); } else if (sAll) debt.push(['Debt due within a year', sAll]); else { if (sLt) debt.push(['Long-term debt due within a year', sLt]); if (sX[0]) debt.push(['Short-term borrowing', sX[0]]); }
  const B = pages.balance?.ends?.[0] === ref ? pages.balance.rows : [], below = B.slice(B.findIndex(r => r.tag === 'Assets') + 1);
  // the printed balance sheet has the last word: its debt lines add up without overlaps, while the notes repeat totals
  const known = [...LONG, 'LongTermDebt', ...SHORT_ALL, ...SHORT_LT, ...SHORT_X], rent = r => pages.ifrs && /\bleas(e|es|ing)\b/i.test(r.label) && !/receivable|asset/i.test(r.label), onPage = below.filter(r => r.vals[0] > 0 && !/\btotal\b/i.test(r.label) && (known.includes(r.tag) || rent(r) || (LOAN.test(r.label) && !/receivable|securit|investment|issuance|asset|stock|capital/i.test(r.label))));
  const own = onPage.filter(r => !known.includes(r.tag) && !rent(r)), noRent = pages.leases > 0 && !onPage.some(rent) && pages.leases > 0.03 * debt.reduce((a, d) => a + d[1].v, 0), asRow = r => ({ tag: r.tag, v: r.vals[0], e: { val: r.vals[0] * M, end: ref, form: cash?.e.form, filed: cash?.e.filed, accn: cash?.e.accn } });
  const offPage = debt.length && B.length > 8 && !onPage.length; if (onPage.length) debt.splice(0, debt.length, ...onPage.map(r => [r.label, asRow(r)]));
  if (cash) {
    const bits = [...debt.map(([n, r]) => [n, r.v, r]), ['Cash', -cash.v, cash], ...(inv ? [['Short-term investments', -inv.v, inv]] : [])];
    const lost = !debt.length && R.lately([...LONG, 'LongTermDebt', ...SHORT_ALL, ...SHORT_LT, ...SHORT_X], ref);
    const used = new Set([cash.tag, inv?.tag]), stop = B.findIndex(r => r.tag === 'AssetsCurrent'), begin = B.findIndex(r => r.tag === 'AssetsNoncurrent') + 1; // some balance sheets print long-term assets first
    // other short-term investments printed above "total current assets"
    const more = B.slice(begin < stop ? begin : 0, Math.max(0, stop)).filter(r => !used.has(r.tag) && r.vals[0] > 0 && LIQUID.test(r.label) && !NOT_LIQUID.test(r.label) && Math.abs(r.vals[0] - (inv?.v || 0)) > 0.0005);
    for (const r of more) bits.push([r.label, -r.vals[0], { e: { val: r.vals[0] * M, end: ref, form: cash.e.form, filed: cash.e.filed, accn: cash.e.accn } }]);
    const shares = more.find(r => /equity/i.test(r.label));
    const clean = !debt.length && !lost && B.length > 8;
    put('netDebt', bits.reduce((s, b) => s + b[1], 0), source(bits.map(([n, x, r]) => ({ ...R.part(n, r.e), v: x })), ref, { period: `On ${ref}`, bridge: bits.map(b => [b[0], b[1]]), ...(clean && !old && !noRent ? { flag: '', note: 'The balance sheet has no loan or bond line, so net debt is just the cash, below zero.' } : flag(noRent && `It also owes ${$}${pages.leases.toFixed(1)}M on leases, and I couldn’t tell whether that is already in here. Check the debt note.`, own.length ? `This counts “${own[0].label}” (${$}${own[0].vals[0].toFixed(1)}M) as debt, by its name on the balance sheet. Check that it belongs.` : offPage ? 'This debt is in the notes but has no line of its own on the balance sheet. Check it.' : lost ? 'It reported debt within the last year, but not on this date. This counts cash only, so check the balance sheet.' : !debt.length && 'I found no debt line, so this counts cash only. Check the balance sheet.', shares && `This takes off “${shares.label}”, which can swing in value. Some people leave that out.`)) }));
  } else put('netDebt', null, gap(`No cash figure for ${ref}. Type debt minus cash from the balance sheet.`));
  return { v, src, ref };
}
