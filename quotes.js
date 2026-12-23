// One quote at the bottom of the folders page. Each visit shows the next one, and it stays put while the page is open.
const QUOTES = [
  ["To value a security, \"use the price of another security that's as similar to it as possible.\"", "— Emanuel Derman, My Life as a Quant"],
  ["\"Multiples are not valuation. They are a shorthand for the valuation process.\"", "— Michael Mauboussin & Dan Callahan, The Math of Value and Growth (2020)"],
  ["\"Much of what passes for valuation is pricing.\"", "— Aswath Damodaran, NYU Stern lecture notes"],
  ["\"No two assets are exactly alike.\"", "— Aswath Damodaran, Damodaran on Valuation (2006)"],
  ["\"But which companies are truly comparable?\"", "— McKinsey, The Right Role for Multiples in Valuation"],
  ["\"Price is what you pay; value is what you get.\"", "— Warren Buffett, 2008 Shareholder Letter, crediting Ben Graham"],
  ["Yardsticks like P/E have \"nothing to do with valuation except to the extent they provide clues\" to future cash flows.", "— Warren Buffett, 2000 Shareholder Letter"],
];
let turn;
try { const n = Number(localStorage.getItem('ccally.v1.quote')) || 0; turn = Math.abs(Math.trunc(n)) % QUOTES.length; localStorage.setItem('ccally.v1.quote', String((turn + 1) % QUOTES.length)); }
catch { turn = Math.floor(Math.random() * QUOTES.length); }
export function quoteLine() {
  const box = document.createElement('figure'), said = document.createElement('blockquote'), from = document.createElement('figcaption');
  box.className = 'quote'; [said.textContent, from.textContent] = QUOTES[turn]; box.append(said, from); return box;
}
