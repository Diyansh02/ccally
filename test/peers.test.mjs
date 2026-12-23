// Made-up companies and text.
import assert from 'node:assert/strict';
import { nameIndex, namedCompetitors, closest, htmlText, industries } from '../server/peers.mjs';
const L = [['Self Corp', 1], ['Alpine Labs, Inc.', 2], ['Brightwave Technology, Inc.', 3], ['Target Corp', 4], ['Mercury Holdings Ltd', 5], ['Quill Systems Inc', 6], ['Quill Software Inc', 7], ['Faraway Inc', 8]].map(([name, cik]) => ({ name, cik, t: 'T' + cik })), I = nameIndex(L);
const names = s => namedCompetitors(htmlText(s), I, 1).map(c => c.cik).sort().join();
assert.equal(names('<p>Our principal competitors include Brightwave Ltd. (Brightwave),</p><div>14</div><p>Alpine Labs, Inc. (Alpine) and others. We buy parts from Faraway.</p>'), '2,3', 'reads across a page break, stops at the sentence end');
assert.equal(names('<p>We compete with Target dates. Our target market is wide. Competitors include Mercury.</p>'), '5', 'an ordinary word is not a company');
assert.equal(names('<p>Our target market is wide. Competitors include Target Corp and Quill.</p>'), '4', 'needs “Corp”, and an ambiguous short name is skipped');
assert.equal(names('<p>We bought Alpine Labs last year. Self competes on price.</p>'), '');
assert.equal(names('<p>It costs less than leading competitors’ products. We partnered with Alpine Labs to build it. We operate in the United Kingdom.</p>'), '');
assert.equal(htmlText('<script>let a;</script ><p>A &amp;amp; B&#8217;s &amp;lt;b&amp;gt; &#x26;amp; &#99999999; C&nbsp;D</p>').trim(), 'A &amp; B’s &lt;b&gt; &amp; C D', 'decodes once, and survives a broken code');
const sic = industries('adsh\tcik\tname\tsic\na\t1\tx\t10\nb\t2\tx\t10\nc\t3\tx\t10\nd\t4\tx\t99\ne\t5\tx\t10');
assert.deepEqual(closest(1, '10', sic, { 1: 100, 2: 300, 3: 60, 4: 100, 5: 9000 }, L, []).map(c => c.cik), [3, 2]);
assert.deepEqual(closest(1, '10', sic, { 2: 300 }, L, []), []);
console.log('Peer ideas: PASS (8 cases)');
