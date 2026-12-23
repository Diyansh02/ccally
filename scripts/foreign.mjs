// Companies from outside the US that file a yearly report with the SEC (forms 20-F and 40-F). Used by the data scripts only. Same file in DCFella and CCAlly.
// SEC's ready-made figures run a year late for companies on international rules (IFRS), so this reads the report's own data file instead.
// It renames the lines it knows to their US names, so one reader (edgar) can do the sums for everyone. Amounts stay in the company's own currency.
import fs from 'node:fs';
import path from 'node:path';

const day = s => Date.parse(s + 'T00:00:00Z') / 864e5, M = 1e6;
const decode = s => s.replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&[a-z]+;/gi, ' ');
const bare = s => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// a company's name without the "Ltd" and "S.A." parts, to see whether two lists mean the same one
export const plainName = s => s.normalize('NFKD').toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, m => /[./]/.test(m) ? '' : ' ').split(/\s+/).filter(w => w && !/^(inc|corp|corporation|company|co|ltd|limited|plc|sa|ag|nv|se|ab|asa|as|oyj|spa|a|s|p|n|v|c|holdings?|group|groupe|the|and|of|publ|societe|anonyme|international)$/.test(w)).join(' ');

// ---------- the report's data file ----------
// Every plain fact: no segment, no share class, just the whole group. Cover facts keep their share class, because that is where the ticker is.
export function readInstance(xml) {
  const when = new Map(), unit = new Map(), facts = [], cover = [];
  for (const m of xml.matchAll(/<(?:\w+:)?context\s[^>]*?id="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?context>/g)) when.set(m[1], { start: /startDate>\s*([\d-]+)/.exec(m[2])?.[1], end: /(?:instant|endDate)>\s*([\d-]+)/.exec(m[2])?.[1], dim: /explicitMember[^>]*>([^<]+)/.exec(m[2])?.[1]?.trim() ?? (/typedMember/.test(m[2]) ? 'typed' : '') });
  for (const m of xml.matchAll(/<(?:\w+:)?unit\s[^>]*?id="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?unit>/g)) if (!/divide/i.test(m[2])) unit.set(m[1], /measure>\s*(?:[\w-]+:)?(\w+)/.exec(m[2])?.[1]);
  for (const m of xml.matchAll(/<([\w-]+):(\w+)\s([^>]*?contextRef="([^"]+)"[^>]*)>([^<]{0,600})</g)) {
    const at = when.get(m[4]); if (!at?.end) continue;
    if (m[1] === 'dei') { cover.push({ n: m[2], v: decode(m[5]).trim(), dim: at.dim, end: at.end }); continue; }
    const u = unit.get(/unitRef="([^"]+)"/.exec(m[3])?.[1]); if (at.dim || !u || !/^-?[\d.]+(e-?\d+)?$/i.test(m[5].trim())) continue;
    facts.push({ tag: m[2], std: /^(ifrs-full|us-gaap)$/.test(m[1]) ? m[1] : '', u, val: Number(m[5]), start: at.start, end: at.end });
  }
  return { facts, cover };
}

// ---------- one US share can stand for several ordinary ones, or part of one ----------
const WORD = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, sixteen: 16, twenty: 20, 'twenty-five': 25, thirty: 30, forty: 40, fifty: 50, 'one hundred': 100, half: 0.5, third: 1 / 3, quarter: 0.25, fourth: 0.25, fifth: 0.2, sixth: 1 / 6, eighth: 0.125, tenth: 0.1, twentieth: 0.05 };
const PART = '(?:one|1|a)[- ](?:half|third|quarter|fourth|fifth|sixth|eighth|tenth|twentieth)', WHOLE = Object.keys(WORD).filter(w => WORD[w] >= 1).sort((a, b) => b.length - a.length).join('|'), NUM = `(${PART}|\\d+\\s?/\\s?\\d+|\\d+(?:\\.\\d+)?|(?:${WHOLE}))`;
const number = s => { const t = s.toLowerCase().trim(), f = /^(\d+)\s?\/\s?(\d+)$/.exec(t), p = new RegExp(`^${PART}$`).test(t) && t.split(/[- ]/).at(-1); return f ? f[1] / f[2] : p ? WORD[p] : WORD[t] ?? Number(t); };
export function shareRatio(text) {
  const t = text.replace(/[‐‑–]/g, '-'), a = new RegExp(`(?:each|every|one ads|one adr)\\b[^.;]{0,90}?\\brepresent\\w*\\s+(?:by\\s+|the right to receive\\s+|the right to\\s+|an? (?:ownership )?interest in\\s+|ownership of\\s+|a beneficial interest in\\s+)*${NUM}\\b`, 'i').exec(t), b = new RegExp(`${NUM}\\s*(?:\\(\\d+\\)\\s*)?(?:adss?|adrs?|american depositary (?:shares|receipts))\\s*(?:\\([^)]*\\)\\s*)?(?:,\\s*)?represent\\w*\\s+(?:one|1)\\b(?!-)`, 'i').exec(t);
  const ninths = /represent\w*\s+(one|two|three|four|five|six|seven|eight|nine)-(half|third|quarter|fourth|fifth|sixth|seventh|eighth|ninth|tenth)s?\b/i.exec(t), PARTS = 'half third quarter fourth fifth sixth seventh eighth ninth tenth'.split(' '); if (ninths) return WORD[ninths[1].toLowerCase()] / [2, 3, 4, 4, 5, 6, 7, 8, 9, 10][PARTS.indexOf(ninths[2].toLowerCase())]; // "five-ninths of one share"
  const many = new RegExp(`\\b(?:(?:each|every)\\s+)${NUM}\\s+(?:of which\\s+)?(?:(?:adss?|american depositary shares)\\s+)?represent\\w*\\s+${NUM}\\b`, 'i').exec(t) || new RegExp(`${NUM}\\s+(?:adss?|american depositary shares)\\s+represent\\w*\\s+${NUM}\\b`, 'i').exec(t); if (many) return number(many[2]) / number(many[1]); // "every three ADSs represent two shares"
  const x = a && number(a[1]), y = b && number(b[1]); if (y > 1 && (!x || b.index < a.index)) return 1 / y; return x > 0 && x <= 1000 ? x : null;
}

// ---------- international names to US names: the first one the report uses wins ----------
const NAMES = {
  Assets: ['Assets'], StockholdersEquity: ['EquityAttributableToOwnersOfParent', 'Equity'], LiabilitiesAndStockholdersEquity: ['EquityAndLiabilities'], AssetsCurrent: ['CurrentAssets'], AssetsNoncurrent: ['NoncurrentAssets'], MinorityInterest: ['NoncontrollingInterests'],
  Revenues: ['Revenue', 'RevenueFromContractsWithCustomers', 'RevenueAndOperatingIncome', 'RevenueFromSaleOfGoods'],
  OperatingIncomeLoss: ['ProfitLossFromOperatingActivities'],
  IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest: ['ProfitLossBeforeTax'],
  InterestExpense: ['InterestExpense', 'FinanceCosts', 'InterestExpenseOnBorrowings'], IncomeTaxExpenseBenefit: ['IncomeTaxExpenseContinuingOperations'],
  NetIncomeLoss: ['ProfitLossAttributableToOwnersOfParent', 'ProfitLossAttributableToOrdinaryEquityHoldersOfParentEntity'], ProfitLoss: ['ProfitLoss'],
  DepreciationDepletionAndAmortization: ['AdjustmentsForDepreciationAndAmortisationExpense', 'DepreciationAndAmortisationExpense', 'AdjustmentsForDepreciationAndAmortisationExpenseAndImpairmentLossReversalOfImpairmentLossRecognisedInProfitOrLoss', 'DepreciationAmortisationAndImpairmentLossReversalOfImpairmentLossRecognisedInProfitOrLoss'],
  Depreciation: ['AdjustmentsForDepreciationExpense', 'DepreciationExpense', 'DepreciationPropertyPlantAndEquipment'], AmortizationOfIntangibleAssets: ['AdjustmentsForAmortisationExpense', 'AmortisationExpense', 'AmortisationIntangibleAssetsOtherThanGoodwill'],
  CashAndCashEquivalentsAtCarryingValue: ['CashAndCashEquivalents'], ShortTermInvestments: ['CurrentInvestments', 'ShorttermInvestmentsClassifiedAsCashEquivalents'],
  LongTermDebt: ['Borrowings'], LongTermDebtNoncurrent: ['LongtermBorrowings', 'NoncurrentPortionOfNoncurrentBorrowings'], DebtCurrent: ['CurrentBorrowingsAndCurrentPortionOfNoncurrentBorrowings'], LongTermDebtCurrent: ['CurrentPortionOfLongtermBorrowings'], ShortTermBorrowings: ['ShorttermBorrowings', 'CurrentBorrowings'],
  WeightedAverageNumberOfDilutedSharesOutstanding: ['AdjustedWeightedAverageShares'], WeightedAverageNumberOfSharesOutstandingBasic: ['WeightedAverageShares'],
  PaymentsToAcquirePropertyPlantAndEquipment: ['PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities', 'PurchaseOfPropertyPlantAndEquipmentIntangibleAssetsOtherThanGoodwillInvestmentPropertyAndOtherNoncurrentAssets'],
  NetCashProvidedByUsedInOperatingActivities: ['CashFlowsFromUsedInOperatingActivities', 'CashFlowsFromUsedInOperatingActivitiesContinuingOperations'],
};
const WEAR = /depreci|amorti/i, NOT_WEAR = /debt|discount|premium|issu|financ|borrow|loan|bond|note|grant|deferred|contract|compensation|securit|accretion|right to|tax/i, SPARE = ['OtherDepreciationAndAmortization', 'FinanceLeaseRightOfUseAssetAmortization', 'DepreciationNonproduction', 'CapitalizedComputerSoftwareAmortization1'];
const GEAR = /capital expenditure|\b(purchases?|additions?|acquisitions?|payments?|expenditures?|investments?|acquired?)\b.*\b(property|plant|equipment|fixed assets|tangible)/i, NOT_GEAR = /proceeds|disposal|\bsales?\b|\bsold\b|subsid|business|payable|accrued|non.?cash|excess/i;
const NET = /,?\s*net of\b.*$|NetOf\w*$/i; // "net of sale proceeds" is still the spending line
const GEAR_TAG = /(Purchase|Payments|Acqui|Investment|Expenditure|Additions|Advance)\w*(PropertyPlant|Property(And)?Equipment|LandUseRights|Machinery|FixedAssets|ConstructionInProcess|CapitalImprovements|Vessels|ExplorationAndEvaluation|OtherLongtermAssets|AssetAndAdvance|MineralStreamInterests|MineralRoyaltyInterest)/, NOT_GEAR_TAG = /Proceeds|Sales?Of|Dispos|NotYet|Payable|Accrued|Subsid|Business|Gain|Loss|Associate/;
// sales and share counts under a name of the company's own, tried only when the usual lines are missing
const SALES = /^(own_)?(RevenueFromRenderingOfTelecommunicationServices|(Total|Net)?(Operating)?(Revenues?|Sales)(FromSales|AndOther(Operating)?(Income|Revenues?)|Net|FromContinuingOperations|FromSaleOfGold)?|RevenuesFromSales|SalesRevenue|NetRevenues?|TotalNetRevenues?)$/i;
const DILUTED = /^(own_)?(?=.*(dilut|potential))(?=.*weighted)(?!.*(effect|increase|adjust|restrict\w*$|earnings|loss)).*(share|number)/i, BASIC = /^(own_)?(?=.*weighted)(?!.*(effect|increase|adjust|dilut|price|fair|earnings|exercise|remaining)).*share/i;
const isYear = f => f.start && day(f.end) - day(f.start) > 339 && day(f.end) - day(f.start) < 386;

// `faces` = the lines printed on the balance sheet and the cash flow statement: [{tag, label}], tag as SEC writes it, like ifrs-full_Revenue
export function toUsNames({ facts, cover }, faces, doc) {
  const count = {}; for (const f of facts) if (/^[A-Z]{3}$/.test(f.u)) count[f.u] = (count[f.u] || 0) + 1;
  const cur = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0]; if (!cur) return null;
  const mine = facts.filter(f => f.u === cur || f.u === 'shares'), by = new Map(); for (const f of mine) { const k = f.std ? f.tag : 'own_' + f.tag; if (!by.has(k)) by.set(k, []); by.get(k).push(f); }
  const ref = (by.get('Assets') || by.get('EquityAndLiabilities') || by.get('LiabilitiesAndStockholdersEquity') || by.get('EquityAttributableToOwnersOfParent') || by.get('Equity') || []).filter(f => !f.start).map(f => f.end).sort().at(-1); if (!ref) return null;
  const now = k => (by.get(k) || []).some(f => f.end === ref && (!f.start || isYear(f))), ifrs = mine.some(f => f.std === 'ifrs-full'), gaap = {}, was = new Map();
  const put = (to, k) => { was.set(k, to); const units = (gaap[to] ||= { units: {} }).units; for (const f of by.get(k) || []) (units[f.u === 'shares' ? 'shares' : 'USD'] ||= []).push({ start: f.start, end: f.end, val: f.val, ...doc }); };
  const keyOf = r => /^(ifrs-full|us-gaap)_/.test(r.tag) ? r.tag.replace(/^[\w-]+?_/, '') : 'own_' + r.tag.replace(/^[^_]*_/, ''), printed = new Set([...faces.cash, ...faces.balance].map(keyOf));
  if (ifrs) for (const [to, from] of Object.entries(NAMES)) { const k = from.find(x => printed.has(x) && now(x)) || from.find(now); if (k) put(to, k); }
  else for (const k of by.keys()) if (!k.startsWith('own_')) put(k, k);
  const hints = {}, sum = (to, val, unit = 'USD') => { gaap[to] = { units: { [unit]: [{ end: ref, val, ...doc }] } }; };
  const covers = cover.filter(c => c.n === 'EntityCommonStockSharesOutstanding' && Number(c.v) > 0), whole = covers.filter(c => !c.dim).at(-1), kinds = covers.filter(c => c.dim && !/adr|ads|deposit|treasury|preferred(Limited|Stock)|series\d/i.test(c.dim.split(':').at(-1))), cover1 = whole ? Number(whole.v) : kinds.reduce((a, c) => a + Number(c.v), 0), sheet = ['CommonStockSharesOutstanding', 'NumberOfSharesOutstanding'].map(k => (by.get(k) || []).filter(f => f.u === 'shares' && !f.start && f.end === ref).at(-1)?.val).find(Boolean), dil = ['WeightedAverageNumberOfDilutedSharesOutstanding', 'AdjustedWeightedAverageShares'].map(k => (by.get(k) || []).filter(f => f.u === 'shares' && f.end === ref && isYear(f)).at(-1)?.val).find(Boolean), alike = (a, b) => a / b > 0.6 && a / b < 1.7, one = kinds.map(c => Number(c.v)), top = Math.max(0, ...one), cover2 = !whole && one.length > 2 && Math.abs(top * 2 / cover1 - 1) < 0.02 ? top : cover1, onCover = cover2 && sheet && dil && !alike(cover2, dil) && alike(sheet, dil) ? sheet : cover2; // covers have typing mistakes too: two counts that agree beat one that doesn't
  if (!['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'].some(t => gaap[t]?.units.USD?.some(f => f.end === ref && isYear(f)))) { const k = [...by.keys()].filter(k => SALES.test(k) && now(k)).sort((a, b) => Math.max(...by.get(b).filter(f => f.end === ref).map(f => f.val)) - Math.max(...by.get(a).filter(f => f.end === ref).map(f => f.val)))[0]; if (k) { put('Revenues', k); hints.sales = 'The company uses a name of its own for this line, so check it is its total sales.'; } }
  if (!gaap.CashAndCashEquivalentsAtCarryingValue && now('Cash') && now('CashEquivalents')) { const v = k => by.get(k).filter(f => !f.start && f.end === ref).at(-1)?.val; if (v('Cash') != null && v('CashEquivalents') != null) sum('CashAndCashEquivalentsAtCarryingValue', v('Cash') + v('CashEquivalents')); }
  if (!gaap.CashAndCashEquivalentsAtCarryingValue && printed.has('Cash') && now('Cash')) put('CashAndCashEquivalentsAtCarryingValue', 'Cash');
  // no line for profit before tax: it is the profit plus the tax, by definition
  { const pre = 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', usd = t => gaap[t]?.units.USD || [], has = t => usd(t).some(f => f.end === ref && isYear(f)); if (!has('OperatingIncomeLoss')) {
    if (!has(pre) && !has('IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments') && has('ProfitLoss') && has('IncomeTaxExpenseBenefit')) gaap[pre] = { units: { USD: usd('ProfitLoss').flatMap(p => { const t = usd('IncomeTaxExpenseBenefit').find(t => t.start === p.start && t.end === p.end); return t ? [{ ...p, val: p.val + t.val }] : []; }) } };
    if (!['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt'].some(has)) { const k = [...by.keys()].find(k => /^(own_)?InterestExpense(Operating|NetOf\w+|DebtAndBorrowings)$/.test(k) && now(k)); if (k) put('InterestExpense', k); } } }
  // Share counts go wrong most often: some reports give no diluted count, and some give it in thousands. The number on the cover settles both.
  { const D = 'WeightedAverageNumberOfDilutedSharesOutstanding', year = k => (by.get(k) || []).filter(f => f.u === 'shares' && f.end === ref && (!f.start || isYear(f))).at(-1), std = (gaap[D]?.units.shares || []).filter(f => f.end === ref && isYear(f)).at(-1), fits = v => { if (!onCover) return v > 1e5 ? v : null; const m = [1, 1e3, 1e6, 1e-3, 1e-6].find(m => v * m / onCover > 0.5 && v * m / onCover < 2.2); return m ? v * m : null; }, had = std && fits(std.val), keys = [...by.keys()];
    const use = (val, why) => { gaap[D] = { units: { shares: [{ start: whenYear.start, end: ref, val, ...doc }] } }; delete gaap.WeightedAverageNumberOfSharesOutstandingBasic; if (why) hints.shares = why; }, whenYear = mine.find(f => f.end === ref && isYear(f)) || { start: ref };
    if (!std || !had || had !== std.val) { const d = keys.filter(k => DILUTED.test(k)).map(year).map(f => f && fits(f.val)).find(Boolean), b = ['WeightedAverageShares', 'WeightedAverageNumberOfSharesOutstandingBasic', ...keys.filter(k => BASIC.test(k))].map(year).map(f => f && fits(f.val)).find(Boolean), n = fits(year('NumberOfSharesOutstanding')?.val);
      if (had) use(had, 'The report’s data gives this count in the wrong units. I set it right using the count on its cover.'); else if (d) use(d); else if (b) use(b, 'The report gives no diluted count, so this is the basic one. It leaves out shares that options could add.'); else if (n || onCover) use(n || onCover, 'The report gives no diluted count, so this is the number of shares there are. It leaves out shares that options could add.'); }
    else if (onCover && (onCover / std.val > 1.12 || (onCover / std.val < 0.88 && sheet && Math.abs(sheet / onCover - 1) < 0.05))) { const b = year('WeightedAverageShares') || year('WeightedAverageNumberOfSharesOutstandingBasic'); use(onCover + Math.max(0, b ? std.val - b.val : 0), 'The number of shares changed a lot during the year, so this is the count at the end of it, plus what options could add, and not the year’s average.'); } }
  // wear and tear printed under a name of its own
  const spare = SPARE.filter(t => !gaap[t]); for (const r of faces.cash) { const k = keyOf(r); if (!was.has(k) && now(k) && WEAR.test(r.label) && !NOT_WEAR.test(r.label) && spare.length) put(spare.shift(), k); }
  // spending on new gear, when no standard line has it: add up the printed lines that say so
  if (!['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'].some(t => gaap[t]?.units.USD?.some(f => f.end === ref))) {
    const ks = [...new Set(faces.cash.filter(r => (GEAR.test(r.label) || GEAR_TAG.test(r.tag)) && !NOT_GEAR.test(r.label.replace(NET, '')) && !NOT_GEAR_TAG.test(r.tag.replace(NET, ''))).map(keyOf))].filter(now), sum = new Map(); for (const k of ks) { const once = new Set(); for (const f of by.get(k)) { const p = f.start + f.end, o = sum.get(p); if (once.has(p)) continue; once.add(p); sum.set(p, { start: f.start, end: f.end, val: (o?.val || 0) + Math.abs(f.val), n: (o?.n || 0) + 1, ...doc }); } }
    const all = [...sum.values()].filter(x => x.n === ks.length).map(({ n, ...x }) => x); if (all.length) { gaap.PaymentsToAcquirePropertyPlantAndEquipment = { units: { USD: all } }; hints.capex = `Read from “${faces.cash.find(r => keyOf(r) === ks[0]).label.slice(0, 80)}”${ks.length > 1 ? ` and ${ks.length - 1} more ${ks.length === 2 ? 'line' : 'lines'}` : ''}, which may cover more than new gear.`; }
  }
  const row = r => { const k = keyOf(r), f = (by.get(k) || []).filter(f => f.end === ref && (!f.start || isYear(f))).at(-1); return f && { tag: was.get(k) || k, label: r.label, vals: [f.val / M] }; }, once = l => { const seen = new Set(); return l.map(row).filter(r => r && !seen.has(r.tag) && seen.add(r.tag)); };
  const said = n => cover.filter(c => c.n === n);
  const lease = (by.get('LeaseLiabilities') || []).filter(f => !f.start && f.end === ref).at(-1);
  return { cur, ref, ifrs, facts: { cik: doc.cik, facts: { 'us-gaap': gaap, dei: onCover ? { EntityCommonStockSharesOutstanding: { units: { shares: [{ end: (whole || covers[0]).end, val: onCover, ...doc }] } } } : {} } }, hints,
    pages: { foreign: true, cur, ifrs, leases: ifrs && lease ? lease.val / M : 0, cash: { months: 12, ends: [ref], rows: once(faces.cash), url: doc.url, form: doc.form, filed: doc.filed }, balance: { ends: [ref], rows: once(faces.balance) } },
    country: said('EntityAddressCountry')[0]?.v || '', titles: said('Security12bTitle'), symbols: said('TradingSymbol') };
}

// ---------- money ----------
// How many US dollars one unit buys: the European Central Bank's daily rates, and the Federal Reserve's for Taiwan.
export async function rates() {
  const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${new URL(u).hostname} answered ${r.status}`); return r.text(); };
  const x = await get('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml'), on = /time='([\d-]+)'/.exec(x)?.[1], per = Object.fromEntries([...x.matchAll(/currency='([A-Z]{3})' rate='([\d.]+)'/g)].map(m => [m[1], Number(m[2])]));
  if (!on || !(per.USD > 0.5 && per.USD < 2)) throw new Error('The ECB file was not in the shape I expected.');
  const sig = v => Number(v.toPrecision(7)), usd = { USD: 1, EUR: per.USD }; for (const [c, r] of Object.entries(per)) if (c !== 'USD') usd[c] = sig(per.USD / r);
  const also = {}; try { const h = bare(await get('https://www.federalreserve.gov/releases/h10/current/')), d = /Release Date:?\s*([A-Z]\w+ \d+, \d{4})/i.exec(h)?.[1], t = /TAIWAN(?: DOLLAR)?\s+(?:DOLLAR\s+)?((?:[\d.]+\s+|ND\s+)+)/i.exec(h)?.[1].trim().split(/\s+/).filter(v => v !== 'ND').at(-1); if (Number(t) > 20 && Number(t) < 50) { usd.TWD = sig(1 / Number(t)); also.TWD = d ? new Date(d + ' UTC').toISOString().slice(0, 10) : 'this week'; } else throw new Error('the table has changed shape'); } catch (e) { console.log('Taiwan dollar left out: ' + e.message); }
  return { on, usd, also };
}

// ---------- collecting ----------
// Some covers don't say what one US share stands for, or only mention an older kind. foreign.json has those, checked by hand.
const KNOWN = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'foreign.json'), 'utf8'));
const names = new Intl.DisplayNames(['en'], { type: 'region' }), land = c => { try { return /^[A-Z]{2}$/.test(c) ? names.of(c) : ''; } catch { return ''; } };
// "ROYAL BANK OF CANADA" reads better as "Royal Bank of Canada", but HSBC, SAP and PLC should stay as they are
const calm = (s, t) => (/[a-z]/.test(s) ? s : s.replace(/[A-Z][A-Z’']*/g, w => w === t || /^(SPA|ASA|SAB|USA)$/.test(w) || (w.length < 3 && !/^(CO|OF|DE)$/.test(w)) || !/[AEIOUY]/.test(w) && w !== 'LTD' ? w : w[0] + w.slice(1).toLowerCase())).replace(/\s*\/[A-Z]{0,5}\/?\s*$/i, '').replace(/ (And|Of|The|For|De)(?= )/g, x => x.toLowerCase()).trim();

// sec(url, 'text' | 'json', extra headers). skip = CIKs we already have. keep = where to save what was read, so a report is only read once.
export async function collectForeign({ sec, want = 400, skip = new Set(), keep, have = new Map(), log = console.log }) {
  const now = new Date(), quarters = Array.from({ length: 6 }, (_, n) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3 * n, 1)); return [d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) + 1]; }), newest = new Map();
  for (const [y, q] of quarters) { const t = await sec(`https://www.sec.gov/Archives/edgar/full-index/${y}/QTR${q}/form.idx`, 'text').catch(() => ''); for (const m of t.matchAll(/^(20-F|40-F)\s+.*?\s{2,}(\d+)\s+(\d{4}-\d\d-\d\d)\s+(\S+)\s*$/gm)) { const o = newest.get(+m[2]); if (!o || m[3] > o.filed) newest.set(+m[2], { form: m[1], filed: m[3], accn: m[4].split('/').at(-1).replace('.txt', '') }); } }
  if (newest.size < 500) throw new Error(`Only ${newest.size} foreign filers in the SEC index. Something changed.`);
  const all = Object.values(await sec('https://www.sec.gov/files/company_tickers.json', 'json')), seen = new Set(), queue = []; // SEC lists the largest first
  for (const c of all) { const f = newest.get(c.cik_str); if (!f || seen.has(c.cik_str) || skip.has(c.cik_str)) continue; seen.add(c.cik_str); if (KNOWN.leave.includes(c.ticker)) continue; queue.push({ t: KNOWN.ticker[c.ticker] || c.ticker, cik: c.cik_str, name: calm(c.title, c.ticker), ...f }); }
  // SEC's list runs roughly from the largest down, but some giants sit near the end: TSMC is 7,113th. Those trade on the New York Stock Exchange, so its companies go first.
  const board = new Map((await sec('https://www.sec.gov/files/company_tickers_exchange.json', 'json')).data.map(([cik, , t, x]) => [cik + t, x])), late = q => board.get(q.cik + q.t) === 'NYSE' ? 0 : 1; queue.sort((a, b) => late(a) - late(b)); log(`${queue.length} foreign filers, ${queue.filter(q => !late(q)).length} of them on the New York Stock Exchange.`);
  fs.mkdirSync(keep, { recursive: true }); const out = [], why = {}, twins = new Set(); let i = 0, read = 0;
  // First what the report says, saved as it is. Then what we make of it, worked out fresh each time.
  async function read1(q) {
    const file = path.join(keep, `${q.accn}-${q.t}.json`); try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    const base = `https://www.sec.gov/Archives/edgar/data/${q.cik}/${q.accn.replace(/-/g, '')}/`, list = (await sec(base + 'index.json', 'json')).directory.item.map(x => x.name), data = list.find(n => /_htm\.xml$/.test(n)) || list.find(n => /^[a-z]\w*-\d{8}\.xml$/i.test(n)); let r = { no: 'no data file' };
    if (data) {
      const main = data.replace(/_htm\.xml$/, '.htm'), has = list.includes(main), [xml, sum, about] = await Promise.all([sec(base + data, 'text'), sec(base + 'FilingSummary.xml', 'text'), sec(`https://data.sec.gov/submissions/CIK${String(q.cik).padStart(10, '0')}.json`, 'json')]);
      const pages = [...sum.matchAll(/<Report [\s\S]*?<\/Report>/g)].map(m => ({ n: decode(/<ShortName>([\s\S]*?)</.exec(m[0])?.[1] || ''), l: /<LongName>([\s\S]*?)</.exec(m[0])?.[1] || '', h: /<HtmlFileName>(.*?)</.exec(m[0])?.[1] })).filter(p => /^R\d+\.htm$/.test(p.h || '') && /- Statement -/i.test(p.l) && !/parenthetical/i.test(p.n)), pick = re => pages.find(p => re.test(p.n))?.h;
      const face = async h => h ? [...(await sec(base + h, 'text')).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m => ({ tag: /defref_([\w-]+)/.exec(m[1])?.[1], label: bare(/<td class="pl[^>]*>([\s\S]*?)<\/td>/.exec(m[1])?.[1] || '') })).filter(x => x.tag && x.label) : [];
      const [cash, balance, front] = await Promise.all([face(pick(/cash.?flow/i)), face(pick(/balance sheet|financial (position|condition)|assets and liabilities/i)), has ? sec(base + main, 'text', { Range: 'bytes=0-900000' }).then(bare).catch(() => '') : '']), said = readInstance(xml);
      r = { url: base + (has ? main : ''), cash, balance, sic: about.sic, trade: about.sicDescription, state: about.addresses?.business?.stateOrCountryDescription || '', about: [...front.matchAll(/represent/gi)].map(m => front.slice(Math.max(0, m.index - 110), m.index + 110)).filter(t => /ADS|ADR|deposit/i.test(t)).slice(0, 12), facts: said.facts, cover: said.cover.filter(c => /^(Security12bTitle|TradingSymbol|EntityCommonStockSharesOutstanding|EntityAddressCountry|EntityIncorporationStateCountryCode)$/.test(c.n)), old: null };
      // a 40-F only shows two years, so keep the older ones from SEC's ready-made figures
      const y = f => new Set(f.filter(x => isYear(x) && /^(Revenue\w*|SalesRevenue\w*|ProfitLoss|NetIncomeLoss)$/.test(x.tag)).map(x => x.end)).size;
      if (y(said.facts) < 3) { const o = (await sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(q.cik).padStart(10, '0')}.json`, 'json').catch(() => null))?.facts || {}, want = new Set(Object.values(NAMES).flat()); r.old = {}; for (const ns of ['ifrs-full', 'us-gaap']) for (const [k, v] of Object.entries(o[ns] || {})) if (ns === 'us-gaap' ? /^(Revenue|Sales|OperatingIncome|NetIncome|Income(Loss|Tax)|Deprec|Amorti|Payments|NetCash|InterestExp)/.test(k) : want.has(k)) r.old[k] = v.units; }
    }
    fs.writeFileSync(file, JSON.stringify(r)); return r;
  }
  function shape(q, s) {
    if (s.no) return s; const doc = { form: q.form, filed: q.filed, accn: q.accn, fp: 'FY', cik: q.cik, url: s.url }, r = toUsNames(s, { cash: s.cash, balance: s.balance }, doc); if (!r) return { no: 'no balance sheet in the data file' };
    const mine = r.symbols.find(x => x.v === q.t), title = r.titles.find(x => mine?.dim && x.dim === mine.dim)?.v || (r.titles.length === 1 ? r.titles[0].v : ''), both = r.titles.some(x => /deposit|\bAD[SR]s?\b/i.test(x.v)), depositary = both || /deposit|\bAD[SR]s?\b/i.test(title), told = r.titles.map(x => x.v).filter(v => /deposit|\bAD[SR]s?\b/i.test(v)).map(shareRatio).find(Boolean), text = s.about.map(shareRatio).find(x => x) || null, us = r.facts.facts['us-gaap'];
    if (s.old) for (const [to, from] of r.ifrs ? Object.entries(NAMES) : Object.keys(us).map(k => [k, [k]])) { const have = us[to]?.units.USD, k = have && from.find(x => s.old[x]?.[r.cur]); for (const f of k ? s.old[k][r.cur] : []) if (/^(20-F|40-F)$/.test(f.form) && f.filed < q.filed) have.push({ start: f.start, end: f.end, val: f.val, form: f.form, filed: f.filed, accn: f.accn }); }
    const { titles, symbols, ...rest } = r; return { ...rest, ratio: told ?? (depositary ? text : title ? 1 : text || 1), depositary, text, title: title.slice(0, 160), sic: s.sic, trade: s.trade, url: s.url, where: (q.form === '40-F' && 'Canada' || (r.country === 'VA' ? 'United States' : land(r.country)) || s.state.split(', ').at(-1).replace(/^[A-Z]{2}$/, 'United States') || 'Outside the US').replace(/^Hong Kong.*/, 'Hong Kong').replace(/^Macao.*/, 'Macao') };
  }
  const one = async q => shape(q, await read1(q));
  async function worker() { while (i < queue.length && out.length < want) { const q = queue[i++], rank = i; try { if (twins.has(q.accn)) continue; twins.add(q.accn); if (have.get(q.t) === q.accn && !fs.existsSync(path.join(keep, `${q.accn}-${q.t}.json`))) { out.push({ rank, ...q, same: 1 }); continue; } const r = await one(q); if (++read % 50 === 0) log(`${read} foreign reports read`); if (r.no) { why[r.no] = (why[r.no] || 0) + 1; continue; } out.push({ rank, ...q, ...r, ratio: KNOWN.ratio[q.t] ?? r.ratio, depositary: r.depositary || KNOWN.ratio[q.t] != null }); } catch (e) { why[e.message] = (why[e.message] || 0) + 1; } } }
  await Promise.all(Array.from({ length: 6 }, worker)); out.sort((a, b) => a.rank - b.rank); log(`${out.length} foreign reports. Left out: ${JSON.stringify(why)}`); return out;
}

// ---------- writing ----------
// Collects, lets the app's own reader turn each report into a company file, and writes data/world.json (rates and list) and data/w/. A report that hasn't changed is not read again.
// turn(company) -> the file to save, or null when too much is missing. more(rates) -> anything else to keep in world.json.
export async function makeWorld({ app, root, turn, more = async () => ({}), want = 450 }) {
  const who = process.env.SEC_CONTACT; if (!/\S+@\S+\.\S+/.test(who || '')) throw new Error('Set SEC_CONTACT to your email. SEC asks every program for one.');
  let next = 0; const lane = async () => { const now = Date.now(), at = Math.max(now, next); next = at + 125; if (at > now) await new Promise(r => setTimeout(r, at - now)); }; // 8 a second; SEC allows 10
  const sec = async (u, as = 'text', headers = {}) => { for (let n = 0; ; n++) { await lane(); try { const r = await fetch(u, { headers: { 'User-Agent': `${app} ${who}`, ...headers }, redirect: 'error', signal: AbortSignal.timeout(90000) }); if (r.ok) return await r[as](); if (r.status === 404 || n > 2) throw Object.assign(new Error(`SEC answered ${r.status}`), { final: true }); } catch (e) { if (e.final || n > 2) throw e; } await new Promise(r => setTimeout(r, 1500 * (n + 1))); } };
  const data = path.join(root, 'data'), dir = path.join(data, 'w'), read = (f, no) => { try { return JSON.parse(fs.readFileSync(path.join(data, f), 'utf8')); } catch { return no; } }, was = read('world.json', { list: [] }), us = read('index.json').list, ind = read('industry.json'), fx = await rates();
  const old = new Map(was.list.map(c => [c.t, read(`w/${c.t}.json`)]).filter(x => x[1])), have = new Map([...old].map(([t, c]) => [t, c.accn])), got = await collectForeign({ sec, want, skip: new Set(us.map(c => c.cik)), keep: process.env.FOREIGN_CACHE || path.join(root, '.cache/foreign'), have }), taken = new Set(us.map(c => c.t)), done = [], no = {};
  // then Europe's own reports, for companies the SEC doesn't have. If that site is down, last time's stay.
  const again = t => { const c = old.get(t), row = was.list.find(r => r.t === t); if (c && row) got.push({ ...row, field: row.g, accn: c.accn, same: 1 }); };
  try { const { collectEurope } = await import('./europe.mjs'), eu = await collectEurope({ keep: process.env.EUROPE_CACHE || path.join(root, '.cache/europe'), have, taken: new Set([...us, ...got].map(c => plainName(c.name))) }); got.push(...eu); eu.late.forEach(again); }
  catch (e) { console.log('Europe kept from last time: ' + e.message); for (const [t, c] of old) if (typeof c.cik === 'string') again(t); }
  const drop = (why, t) => { (no[why] ||= []).push(t); };
  for (const c of got) {
    if (taken.has(c.t)) { drop('already in the US list', c.t); continue; } if (!c.same && !fx.usd[c.cur]) { drop('no exchange rate', c.t + ' ' + c.cur); continue; }
    let f; try { f = c.same ? old.get(c.t) : turn(c); } catch (e) { drop(e.message, c.t); continue; } if (!f) { drop('too much is missing', c.t); continue; }
    const file = { ...f, t: c.t, name: c.name, cik: c.cik, accn: c.accn }, sales = file.v?.sales ?? file.ltm?.rev; done.push({ file, row: { t: c.t, name: c.name, cik: c.cik, s: sales > 0 ? Math.round(sales * fx.usd[file.cur]) : null, w: file.where, g: c.field ?? ind.of[c.t] ?? (KNOWN.field[c.t] ? ind.groups.indexOf(KNOWN.field[c.t]) : ind.sic?.[file.sic]) ?? null } }); taken.add(c.t);
  }
  for (const [k, l] of Object.entries(no)) console.log(`Left out, ${k}: ${l.length} (${l.slice(0, 25).join(', ')})`); if (done.length < Math.max(150, was.list.length * 0.8)) throw new Error(`Only ${done.length} companies. Nothing was written.`);
  const extra = await more(fx, was); fs.mkdirSync(dir, { recursive: true }); const keepers = new Set(done.map(d => d.file.t + '.json')); for (const f of fs.readdirSync(dir)) if (!keepers.has(f)) fs.unlinkSync(path.join(dir, f));
  for (const d of done) fs.writeFileSync(path.join(dir, `${d.file.t}.json`), JSON.stringify(d.file));
  fs.writeFileSync(path.join(data, 'world.json'), JSON.stringify({ made: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), fx, ...extra, list: done.map(d => d.row) }));
  console.log(`Wrote ${done.length} companies from ${new Set(done.map(d => d.row.w)).size} countries. Exchange rates of ${fx.on}.`); return done;
}
