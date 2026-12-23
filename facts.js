// Short, true things Ally likes to share.
const FACTS = [
  ['Apples to apples is the whole job. Comparing an apple to a grocery chain is how comps go wrong.', 'wink'],
  ['A share price on its own tells you nothing about size. A $10 share can belong to a bigger company than a $500 one.', 'wow'],
  ['A median doesn’t flinch when one peer is wild. An average does.', 'proud'],
  ['EBITDA sounds like a sneeze. Bless you.', 'wink'],
  ['Every US public company’s reports are free to read on the SEC’s website, EDGAR.', 'happy'],
  ['Net debt can be negative. It just means there is more cash than debt.', 'think'],
  ['NM means “not meaningful”. It’s the most honest thing in the table.', 'love'],
  ['The first spreadsheet for personal computers was VisiCalc, in 1979.', 'wow'],
  ['LTM means “last twelve months”. Some people write TTM, for trailing twelve months. Same idea.', 'think'],
  ['House hunters do comps all the time. They look at what the place next door sold for.', 'happy'],
  ['Companies pick their own year-ends. That’s why we line everyone up on the last twelve months.', 'think'],
  ['EV/EBITDA compares whole businesses, whoever paid for them. P/E only sees the owners’ part.', 'proud'],
  ['Luca Pacioli described double-entry bookkeeping in print in 1494.', 'proud'],
  ['My favourite number is the median. It never shouts.', 'love'],
];
let bag = [];
export function nextFact() {
  if (!bag.length) bag = FACTS.map(f => [f, Math.random()]).sort((a, b) => a[1] - b[1]).map(f => f[0]);
  return bag.pop();
}
