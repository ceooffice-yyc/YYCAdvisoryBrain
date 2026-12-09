// The stored page against the searched text: a long picture must not take the sections after it, and a page that lost text is noticed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitHtml, htmlGap, isRealGap, HTML_LIMIT } from '../server/htmlCheck.js';
import { pageGapNotice } from '../src/extractionNotices.js';

const para = (n) => `Section ${n} explains how the company handled this lever in some detail for the readers.`;
const SECTIONS = Array.from({ length: 12 }, (_, i) => para(i + 1));
const picture = (n) => `<img src="data:image/png;base64,${'A'.repeat(n)}" />`;
/* a Word file like Nuts.com: a few paragraphs, one large picture, then the rest of the sections */
const withPicture = (size) => `<h2>Nuts.com</h2>${SECTIONS.slice(0, 4).map((s) => `<p>${s}</p>`).join('')}<p>${picture(size)}</p>${SECTIONS.slice(4).map((s) => `<p>${s}</p>`).join('')}`;

test('PAGE-01 a page that fits is returned untouched', () => {
  const html = withPicture(1000);
  assert.deepEqual(fitHtml(html), { html, droppedPictures: 0, cut: false });
});

test('PAGE-02 a large picture is left out so that the sections after it are kept (the Nuts.com failure)', () => {
  const html = withPicture(HTML_LIMIT + 5000);
  const out = fitHtml(html);
  assert.equal(out.droppedPictures, 1);
  assert.equal(out.cut, false);
  assert.ok(out.html.length <= HTML_LIMIT);
  for (const s of SECTIONS) assert.ok(out.html.includes(s), `lost: ${s}`);
  assert.match(out.html, /A picture here was too large/);
});

test('PAGE-03 the old way of cutting really did lose the sections after the picture', () => {
  const html = withPicture(HTML_LIMIT + 5000);
  const cutBlindly = html.slice(0, HTML_LIMIT);
  assert.equal(htmlGap(SECTIONS.join('\n'), cutBlindly).missing.length, 8); // sections 5 to 12
  assert.equal(htmlGap(SECTIONS.join('\n'), fitHtml(html).html).missing.length, 0);
});

test('PAGE-04 only as many pictures are dropped as needed, the largest first', () => {
  const html = `<p>${para(1)}</p><p>${picture(60000)}</p><p>${picture(2000)}</p><p>${picture(90000)}</p>`;
  const out = fitHtml(html, 100000);
  assert.equal(out.droppedPictures, 1);
  assert.ok(out.html.includes(picture(60000)) && out.html.includes(picture(2000)));
  assert.ok(!out.html.includes(picture(90000)));
});

test('PAGE-05 a page that is still too long is cut at the end of a block and every open list and table is closed', () => {
  const items = Array.from({ length: 400 }, (_, i) => `<li>Item number ${i} of a very long list that goes on and on.</li>`).join('');
  const html = `<h2>Long</h2><ul>${items}</ul><p>after</p>`;
  const out = fitHtml(html, 5000);
  assert.equal(out.cut, true);
  assert.ok(out.html.length <= 5000 + 10);
  assert.match(out.html, /<\/li><\/ul>$/);
  assert.equal((out.html.match(/<ul>/g) || []).length, (out.html.match(/<\/ul>/g) || []).length);
  const table = `<table><tbody>${Array.from({ length: 300 }, (_, i) => `<tr><td><p>Row ${i}</p></td><td><p>Some value for row ${i}</p></td></tr>`).join('')}</tbody></table>`;
  const cutTable = fitHtml(table, 4000).html;
  assert.match(cutTable, /<\/tr><\/tbody><\/table>$/);
  assert.equal((cutTable.match(/<tr>/g) || []).length, (cutTable.match(/<\/tr>/g) || []).length);
});

test('PAGE-06 a healthy page has no gap, whatever its spacing, bullets or list numbers', () => {
  const text = ['Industry: Trading (F&B)', '1. Strategy Link: founders do not need to do everything themselves', 'The company grew by adding a loyalty club which lifted repeat orders.'].join('\n');
  const html = '<p>Industry: Trading (F&amp;B)</p><ol><li><strong>Strategy Link:</strong>founders do not need to do everything   themselves</li></ol><p>The company grew by adding a <em>loyalty club</em> which lifted repeat orders.</p>';
  const gap = htmlGap(text, html);
  assert.equal(gap.missing.length, 0);
  assert.equal(gap.total, 2); // the short "Industry" line (under 20 letters) is not compared
  assert.equal(pageGapNotice(text, html).length, 0);
});

test('PAGE-07 a page that lost its later sections is reported, with the first missing paragraph', () => {
  const text = SECTIONS.join('\n');
  const html = SECTIONS.slice(0, 4).map((s) => `<p>${s}</p>`).join('');
  const gap = htmlGap(text, html);
  assert.equal(gap.missing.length, 8);
  assert.equal(isRealGap(gap), true);
  const [n] = pageGapNotice(text, html);
  assert.equal(n.level, 'warn');
  assert.match(n.text, /missing 8 of 12 paragraphs/);
  assert.ok(n.text.includes('Section 5 explains'));
});

test('PAGE-08 no stored page means nothing to compare, and one odd line is not a warning', () => {
  assert.deepEqual(htmlGap(SECTIONS.join('\n'), ''), { total: 0, missing: [] });
  assert.equal(pageGapNotice(SECTIONS.join('\n'), '').length, 0);
  const text = `${SECTIONS.join('\n')}\nFooter: confidential draft for internal use only`;
  const html = SECTIONS.map((s) => `<p>${s}</p>`).join('');
  assert.equal(htmlGap(text, html).missing.length, 1);
  assert.equal(isRealGap(htmlGap(text, html)), false);
});
