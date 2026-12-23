// "Where do I find this?": what a number means, which page shows it, what its line is called, and a box to type it in. Opened from the builder. Same file in DCFella and CCAlly.
// The page labels were read off each site on 22 December 2026. They only link out: nothing is fetched from these sites.
import { esc } from './viz.js';
import { native } from './native.js';
import { prices, nyTime } from './prices.js';
import { homeOf } from './world.js';

const dash = t => encodeURIComponent(t.replace(/\./g, '-')), dot = t => encodeURIComponent(t.replace(/-/g, '.'));
const SITES = {
  yahoo: ['Yahoo Finance', (t, p) => t ? `https://finance.yahoo.com/quote/${homeOf(t) ? encodeURIComponent(t) : dash(t)}/${p}` : 'https://finance.yahoo.com/'],
  finviz: ['Finviz', t => t ? `https://finviz.com/quote.ashx?t=${dash(t)}` : 'https://finviz.com/'],
  tv: ['TradingView', (t, p) => t ? `https://www.tradingview.com/symbols/${dot(t)}/${p}` : 'https://www.tradingview.com/'],
  gov: ['US Treasury', () => 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve', 1],
  nyu: ['NYU Stern', (t, p) => `https://pages.stern.nyu.edu/~adamodar/New_Home_Page/${p}`, 1],
  sec: ['SEC', t => t ? `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${dash(t)}&type=10-K` : 'https://www.sec.gov/search-filings'],
};
const STATS = 'the Statistics page', INCOME = 'Financials, on the Income Statement tab', FV = 'the table under the chart', TV = 'Financials, then Statements';
// site, page, where it opens, the line to look for, what Apple's looked like, a note, and k: the page counts in thousands
const L = (site, page, where, line, eg = '', note = '', k = 0) => ({ site, page, where, line, eg, note, k });
const SHARES = [L('yahoo', 'financials/', INCOME, 'Diluted Weighted Average Shares Outstanding', '14,720,306', 'Use the TTM column if there is one. Yahoo counts in thousands here. Type it as it is and I’ll convert it.', 1), L('tv', 'financials-income-statement/', `${TV}, then Income statement`, 'Diluted shares outstanding', '', 'Use the last column.'), L('finviz', '', FV, 'Shs Outstand', '14.53B', 'This leaves out shares that options could add, so it can be a little low.')];
const SALES = [L('yahoo', 'key-statistics/', STATS, 'Revenue (ttm)', '478.83B', 'TTM means the last twelve months.'), L('finviz', '', FV, 'Sales', '478.83B'), L('tv', 'financials-income-statement/', `${TV}, then Income statement`, 'Total revenue', '', 'Use the TTM column if there is one, or else the newest year.')];
const WHERE = {
  price: ['What one share sells for right now.', [L('yahoo', '', 'the company’s front page', 'The big number at the top', '341.54', 'Use the first one. Ignore “Overnight” and “After hours”.'), L('finviz', '', 'the company’s page', 'The first big number, top right', '341.54', 'Ignore “Aftermarket”.'), L('tv', '', 'the company’s page', 'The big number under the name', '341.54', 'Use the first one, not the overnight price.')]],
  shares: ['How many shares there are, counting the ones that staff options and convertible debt could add.', SHARES],
  netDebt: ['What it owes minus the cash it holds. Below zero means it has more cash than debt.', [L('yahoo', 'balance-sheet/', 'Financials, on the Balance Sheet tab', 'Net Debt', '23,389,000', 'Use the first column, the newest one. Yahoo counts in thousands here. Type it as it is and I’ll convert it. Add a minus sign if it holds more cash than debt.', 1), L('tv', 'financials-balance-sheet/', `${TV}, then Balance sheet`, 'Net debt', '29.04B', 'Use the last column. Sites count debt in different ways, so this can differ from Yahoo.')]],
  sales: ['Everything customers paid it over the last twelve months.', SALES],
  ebitda: ['Profit from running the business, before interest, tax and wear on its machines.', [L('yahoo', 'key-statistics/', STATS, 'EBITDA', '171.49B'), L('tv', 'financials-income-statement/', `${TV}, then Income statement`, 'EBITDA', '', 'Use the TTM column if there is one, or else the newest year.')]],
  ebit: ['Operating profit: what running the business makes, before interest and tax.', [L('yahoo', 'financials/', INCOME, 'Total Operating Profit/Loss', '158,063,000', 'Use the TTM column. Yahoo counts in thousands here. Type it as it is and I’ll convert it.', 1), L('tv', 'financials-income-statement/', `${TV}, then Income statement`, 'Operating income', '', 'Use the TTM column if there is one, or else the newest year.')]],
  earn: ['Net income: what is left for the owners after every bill, interest and tax.', [L('yahoo', 'key-statistics/', STATS, 'Net Income Avi to Common (ttm)', '132.18B'), L('finviz', '', FV, 'Income', '132.18B'), L('tv', 'financials-income-statement/', `${TV}, then Income statement`, 'Net income', '', 'Use the TTM column if there is one, or else the newest year.')]],
  rev: ['Everything customers paid it over the last twelve months.', SALES],
  g: ['How fast sales could grow each year. This one is your judgement, so use these as a starting point.', [L('yahoo', 'analysis/', 'the Analysis page, under Revenue Estimate', 'Sales Growth (year/est)', '10.41%', 'Use the Current Year column. It’s the average of what analysts expect.'), L('finviz', '', FV, 'Sales past 3/5Y', '7.70% 5.53%', 'Two numbers: growth a year over the last three years, then the last five.')]],
  ebitdaM: ['EBITDA as a slice of sales.', [L('tv', 'financials-statistics-and-ratios/', 'Financials, then Statistics', 'EBITDA margin %', '35.81', 'Use the newest full year.'), L('yahoo', 'key-statistics/', STATS, 'EBITDA and Revenue (ttm)', '=171.49B/478.83B', 'Divide the first by the second. You can type the sum just like this.')]],
  da: ['Depreciation and amortization, as a slice of sales.', [L('yahoo', 'financials/', 'Financials, for operating profit, and Statistics, for EBITDA', 'EBITDA minus Total Operating Profit/Loss', '=(171.49B-158.06B)/478.83B', 'Then divide by sales. You can type the whole sum just like this.')]],
  tax: ['The part of its profit that went to tax.', [L('yahoo', 'financials/', INCOME, 'Provision for Income Tax and Pretax Income', '=27,062/159,237', 'Divide the tax by the pretax income, without the minus sign. You can type the sum just like this.')]],
  capex: ['What it spends on buildings and machines, as a slice of sales.', [L('yahoo', 'cash-flow/', 'Financials, on the Cash Flow tab', 'Capital Expenditure, Calculated', '', 'Divide it by Total Revenue from the Income Statement tab. You can type the sum, such as =12,700/478,834.')]],
  nwc: ['Cash that gets stuck in stock and unpaid bills as it grows. No site shows this as one number, so it stays a guess. It starts from NYU Stern’s average for the industry.', []],
  rf: ['What the US government pays to borrow for ten years. It’s the closest thing to a safe return.', [L('gov', '', 'the daily rate table', '10 Yr', '5.02', 'Use the newest row.'), L('nyu', 'home.htm', 'the front page', 'US treasury rate', '4.96%', 'This one is from the start of the month.')]],
  erp: ['The extra return people want for owning stocks instead of a safe bond. A New York University professor, Aswath Damodaran, works it out every month.', [L('nyu', 'home.htm', 'the front page, under Equity Risk Premiums', 'Implied ERP on (this month)', '4.62%', 'Use the first number.')]],
  beta: ['How much the share moves when the whole market moves. 1 moves with it, 2 moves twice as much.', [L('yahoo', 'key-statistics/', STATS, 'Beta (5Y Monthly)', '1.07'), L('finviz', '', FV, 'Beta', '1.07')]],
  kd: ['The interest rate it would pay to borrow today: the safe rate plus a bit for risk.', [L('nyu', 'datafile/ratings.html', 'the table of ratings and spreads', 'Spread is', '0.55%', 'Find the company’s credit rating, then add its spread to the safe rate. You can type the sum, such as =5.02+0.55.')]],
  dw: ['How much of the company is paid for by lenders, with the owners’ part counted at today’s share price.', [L('yahoo', 'key-statistics/', STATS, 'Total Debt (mrq) and Market Cap', '=94.48B/(94.48B+4.78T)', 'Debt, divided by debt plus market cap. You can type the sum just like this.')]],
  g_tv: ['How fast it could grow forever. No site can tell you this. Nothing can outgrow the whole economy forever, so keep it well below the safe rate. 2% to 3% is common.', []],
  mult: ['The price of the whole company, divided by its EBITDA. This is a guess about year five.', [L('finviz', '', FV, 'EV/EBITDA', '29.11'), L('yahoo', 'key-statistics/', `${STATS}, under Valuation Measures`, 'Enterprise Value/EBITDA', '', 'Use the Current column.'), L('tv', 'financials-statistics-and-ratios/', 'Financials, then Statistics', 'Enterprise value to EBITDA ratio', '29.15', 'Use the Current column.')]],
  debt: ['Everything it has borrowed.', [L('yahoo', 'balance-sheet/', 'Financials, on the Balance Sheet tab', 'Total Debt', '80,111,000', 'Use the first column. Yahoo counts in thousands here. Type it as it is and I’ll convert it.', 1), L('tv', 'financials-balance-sheet/', `${TV}, then Balance sheet`, 'Total debt', '85.76B', 'Use the last column. Sites count debt in different ways, so this can differ from Yahoo.')]],
  pref: ['A special kind of share that gets paid before the others. Most companies have none, so zero is usually right.', [L('sec', '', 'its list of yearly reports', 'Preferred stock, on the balance sheet', '', 'Open the newest 10-K and look near the bottom of the balance sheet.')]],
  cash: ['Money in the bank, plus investments it could sell quickly.', [L('yahoo', 'key-statistics/', STATS, 'Total Cash (mrq)', '56.72B', 'MRQ means its most recent quarter.')]],
};
export const canFind = k => !!WHERE[k];

let box = null, liked = 'yahoo';
export function closeFind() { if (box?.open) box.close(); }
function dialog(html, name) {
  if (!box) { box = document.createElement('dialog'); box.className = 'helper'; document.body.append(box); box.addEventListener('keydown', e => e.stopPropagation()); /* so Escape closes this, not the folder */ box.addEventListener('pointerdown', e => { if (e.target === box) box.close(); }); }
  box.setAttribute('aria-labelledby', 'fd-title'); box.innerHTML = `<button type="button" class="fd-x" aria-label="Close">×</button><h2 id="fd-title" tabindex="-1">${name}</h2>${html}`; box.onclose = null;
  box.querySelector('.fd-x').onclick = () => box.close(); if (!box.open) box.showModal(); box.scrollTop = 0; return box;
}
const out = (url, text, cls = '') => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="${cls}">${text}</a>`;

// What to do when a site shows another currency, or counts another kind of share.
const abroad = o => {
  const h = homeOf(o.t); if (h && o.k === 'price') return `<p class="fd-fine">${h.cur === 'GBP' ? 'This company trades in London, where prices are in pence. Type a p after the number, such as 1,234p, and I’ll turn it into dollars.' : `This company trades in ${h.city}, in ${h.cur}. Type the currency after the price, such as 175.2 ${h.cur}, and I’ll turn it into dollars.`}</p>`;
  const say = o.k === 'shares' && o.ratio && o.ratio !== 1 ? `One US share of this company stands for ${Number(o.ratio.toFixed(4))} ordinary shares, and these sites count ordinary ones. Divide by ${Number(o.ratio.toFixed(4))}: you can type the sum, such as =5,000M/${Number(o.ratio.toFixed(4))}.`
    : o.k === 'price' && o.ratio && o.ratio !== 1 ? 'Use the US price, in dollars. The price on its home exchange is for a different kind of share.'
    : !o.paid ? '' : o.cur && o.cur !== 'USD' && o.k !== 'price' ? `This company reports in ${o.cur}, and these sites usually show ${o.cur} too. Type the currency after the number, such as 900M ${o.cur}, and I’ll turn it into dollars.`
    : 'Not in dollars? Type the currency too, such as 341.5 EUR, £42 or 4,210p. I’ll turn it into dollars.';
  return say ? `<p class="fd-fine">${esc(say)}</p>` : '';
};
// o: cur the currency its reports use, when that isn't dollars; ratio how many ordinary shares one US share stands for; paid: an amount of money.
// k which number, t ticker, name, label, was the number there now, parse(text) -> number or undefined, say(number) -> words, money: counted in $ or shares, millions, use(number, site), auto: offer prices by themselves, back: focus after
export function findNumber(o) {
  const [means, every] = WHERE[o.k], home = homeOf(o.t), all = home ? every.filter(x => x.site !== 'finviz') : every, full = o.t || ''; // Finviz has US shares only
  let at = Math.max(0, all.findIndex(x => x.site === liked));
  const q = s => box.querySelector(s);
  dialog(`<p class="fd-means">${esc(means)}</p>
    ${o.auto ? '<p class="fd-auto"><button type="button" class="btn quiet" id="fd-auto">Fill in prices for me</button><span>Free. Takes about a minute, once.</span></p>' : ''}
    ${all.length > 1 ? `<div class="fd-sites" role="group" aria-label="Where to look">${all.map((x, i) => `<button type="button" data-i="${i}">${SITES[x.site][0]}</button>`).join('')}</div>` : ''}<div id="fd-steps"></div>
    <form id="fd-form"><label for="fd-in">${all.length ? 'Type or paste what it says' : 'Your number'}</label><div><input id="fd-in" autocomplete="off" spellcheck="false" inputmode="text" maxlength="60"><button class="btn" disabled>Use it</button></div><p id="fd-say" role="status"></p>${abroad(o)}</form>`, `${esc(o.label)}${o.name ? ` <span>${esc(o.name)}</span>` : ''}`);
  const inp = q('#fd-in'), go = q('#fd-form .btn'), say = q('#fd-say');
  // A plain number copied from a page that counts in thousands gets its K here, so nobody has to know.
  const value = () => { const raw = inp.value.trim(); return raw ? o.parse(all[at]?.k && /^[\s$(\-−\u202a-\u202e]*[\d,]+[\s)\u202a-\u202e]*$/.test(raw) ? raw.replace(/([\d,]+)/, '$1K') : raw) : undefined; };
  const steps = () => {
    const x = all[at]; if (!x) return; const T = home && x.site !== 'yahoo' ? '' : full; const [site, url, general] = SITES[x.site];
    box.querySelectorAll('[data-i]').forEach((b, i) => b.setAttribute('aria-pressed', i === at));
    q('#fd-steps').innerHTML = `<ol><li>${out(url(T, x.page), `Open ${T && !general ? esc(T) + ' on ' : ''}${site}`, 'btn')}<span>${T || general ? `It opens in a new tab, on ${x.where}.` : `Search for ${esc(o.name || 'the company')} there, then go to ${x.where}.`}</span></li><li>Look for this line:<div class="fd-line"><b>${esc(x.line)}</b>${x.eg ? `<i>${esc(x.eg)}</i>` : '<i>the number</i>'}</div>${x.eg ? '<span>The number shown is Apple’s in December 2026, so you know what to expect.</span>' : ''}${x.note ? `<span>${x.eg ? ' ' : ''}${esc(x.note)}</span>` : ''}</li></ol>`; check();
  };
  const check = () => {
    const v = value(), raw = inp.value.trim(), off = v !== undefined && o.was > 0 && v > 0 && (v / o.was > 3 || v / o.was < 1 / 3); go.disabled = v === undefined; inp.classList.toggle('no', !!raw && v === undefined);
    say.className = off ? 'warn' : ''; say.textContent = !raw ? '' : v === undefined ? 'I can’t read that as this kind of number yet.' : `That’s ${o.say(v)}.${off ? ` It was ${o.say(o.was)}, so check you have the right line${o.money ? ' and the right letter: K, M, B or T' : ''}.` : ''}`;
  };
  box.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { at = Number(b.dataset.i); liked = all[at].site; steps(); }; });
  inp.oninput = check; q('#fd-form').onsubmit = e => { e.preventDefault(); const v = value(); if (v === undefined) return; box.close(); o.use(v, all[at] ? SITES[all[at].site][0] : '', inp.value.trim()); };
  if (o.auto) q('#fd-auto').onclick = () => askKey(o.auto, o.back);
  box.onclose = () => o.back?.(); steps(); (matchMedia('(pointer: fine)').matches ? inp : q('#fd-title')).focus();
}

// Three steps, once. The key is tried the moment it is pasted, so there is nothing else to press.
export function askKey(done, back) {
  const have = prices.ready(), q = s => box.querySelector(s);
  if (native.here) {
    dialog(`<p class="fd-means">The Mac app keeps your key in the Mac’s own Keychain. Add it in Data Settings, and prices fill in by themselves.</p><ol><li>${out('https://finnhub.io/register', 'Get a free key', 'btn')}<span>Sign up at Finnhub, then copy the long code called API key.</span></li><li><button type="button" class="btn quiet" id="fd-set">Open Data Settings</button><span>Paste it there and press Save.</span></li></ol><p class="fd-fine">Finnhub’s free plan is for personal use, so don’t republish its prices.</p>`, 'Today’s prices, by themselves');
    q('#fd-set').onclick = () => { box.close(); native.settings().catch(() => {}); }; box.onclose = () => back?.(); return;
  }
  dialog(`<p class="fd-means">Finnhub is a data service for share prices and company reports. It gives each person a free key, which is like a library card. It fills in today’s price of anything that trades in the US, including Toyota and SAP. It also gets the newest yearly and quarterly reports of any US company, even ones I don’t have. You do this once.</p>
    <ol><li>${out('https://finnhub.io/register', 'Get a free key', 'btn')}<span>Opens Finnhub in a new tab. Sign up there, or sign in.</span></li><li>Copy the long code called <b>API key</b> from its Dashboard page.</li>
    <li><form id="fd-form"><label for="fd-in">Paste it here</label><div><input id="fd-in" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300"><button class="btn">Check it</button></div><p id="fd-say" role="status">${have ? 'A key is saved in this browser and working. Paste a new one to replace it.' : ''}</p></form></li></ol>
    <p class="fd-fine">Your key is saved in this browser only, and is sent to Finnhub and nobody else. The free plan is for personal use, so don’t republish its prices.${have ? ' <button type="button" id="fd-forget">Forget my key</button>' : ''}</p>`, 'Fill numbers in with your own key');
  const inp = q('#fd-in'), say = q('#fd-say'), go = q('#fd-form .btn'); let busy = false;
  const go1 = async () => {
    if (busy || !inp.value.trim()) return; busy = true; go.disabled = true; say.className = ''; say.textContent = 'Trying it on Apple…';
    try { const p = await prices.save(inp.value); inp.value = ''; if (!box.open || !say.isConnected) { done?.(); return; } say.textContent = `It works. Apple is $${p.price.toFixed(2)}, from ${nyTime(new Date(p.at))}.`; done?.(); setTimeout(() => { if (say.isConnected) box.close(); }, 1500); }
    catch (e) { say.className = 'warn'; say.textContent = e.message; busy = false; go.disabled = false; inp.focus(); inp.select(); }
  };
  q('#fd-form').onsubmit = e => { e.preventDefault(); go1(); }; inp.addEventListener('paste', () => setTimeout(go1, 0));
  if (have) q('#fd-forget').onclick = () => { prices.forget(); box.close(); done?.(); };
  box.onclose = () => back?.(); q('#fd-title').focus();
}
