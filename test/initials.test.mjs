// The letters and colour of a person's avatar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialsOf, avatarTone, AVATAR_TONES } from '../src/lib/initials.js';

test('initials: first and last word of a Latin name; one word gives one letter', () => {
  assert.equal(initialsOf('Mei Ling Tan').text, 'MT');
  assert.equal(initialsOf('  vincent   teo ').text, 'VT');
  assert.equal(initialsOf('Aisha').text, 'A');
  assert.equal(initialsOf('Ng').text, 'N');
  assert.equal(initialsOf('(Dr) Lee').text, 'DL');
});

test('initials: Chinese names show the given name (last two characters); short names whole', () => {
  assert.deepEqual(initialsOf('陈美玲'), { text: '美玲', icon: false, cjk: 2 });
  assert.deepEqual(initialsOf('欧阳美玲'), { text: '美玲', icon: false, cjk: 2 });
  assert.deepEqual(initialsOf('林欣'), { text: '林欣', icon: false, cjk: 2 });
  assert.deepEqual(initialsOf('王'), { text: '王', icon: false, cjk: 1 });
  assert.deepEqual(initialsOf('陈 美玲'), { text: '美玲', icon: false, cjk: 2 });
});

test('initials: with no name, an email with two parts gives two letters; otherwise the person icon', () => {
  assert.equal(initialsOf('', 'mei.ling@yycadvisors.com').text, 'ML');
  assert.equal(initialsOf(null, 'a_b-c@x.com').text, 'AC');
  assert.deepEqual(initialsOf('', 'ceooffice@yycadvisors.com'), { text: '', icon: true, cjk: 0 });
  assert.deepEqual(initialsOf('', ''), { text: '', icon: true, cjk: 0 });
  assert.deepEqual(initialsOf(), { text: '', icon: true, cjk: 0 });
});

test('colour: stable for one person, from the email first; always one of the six', () => {
  const a = avatarTone('Mei Ling Tan', 'Mei.Ling@YYCadvisors.com');
  assert.equal(a, avatarTone('', 'mei.ling@yycadvisors.com'), 'naming a person does not change their colour');
  assert.ok(Number.isInteger(a) && a >= 0 && a < AVATAR_TONES.length);
  assert.equal(avatarTone(), avatarTone('', ''));
  const seen = new Set(Array.from({ length: 200 }, (_, i) => avatarTone('', `person${i}@x.com`)));
  assert.equal(seen.size, AVATAR_TONES.length, 'all six colours get used');
});

test('colour: white text on every avatar colour is at least 4.5:1 (WCAG AA)', () => {
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
  for (const c of AVATAR_TONES) assert.ok(1.05 / (lum(c) + 0.05) >= 4.5, `${c} contrast`);
});
