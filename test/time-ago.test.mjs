// The short "last active" wording on the People list. No clock, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { timeAgo } from '../src/timeAgo.js';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const ago = (ms) => new Date(NOW - ms).toISOString();
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

test('TIME-01 someone who never signed in says Never, also for a missing or broken date', () => {
  for (const v of [null, undefined, '', 'not a date']) assert.equal(timeAgo(v, NOW), 'Never');
});

test('TIME-02 minutes and hours, with the singular where it belongs', () => {
  assert.equal(timeAgo(ago(20_000), NOW), 'Just now');
  assert.equal(timeAgo(new Date(NOW + 5 * MIN).toISOString(), NOW), 'Just now'); // a clock a little ahead is not "in the future"
  assert.equal(timeAgo(ago(MIN), NOW), '1 minute ago');
  assert.equal(timeAgo(ago(59 * MIN), NOW), '59 minutes ago');
  assert.equal(timeAgo(ago(HOUR), NOW), '1 hour ago');
  assert.equal(timeAgo(ago(23 * HOUR + 59 * MIN), NOW), '23 hours ago');
});

test('TIME-03 days, then weeks, then the date', () => {
  assert.equal(timeAgo(ago(DAY + HOUR), NOW), 'Yesterday');
  assert.equal(timeAgo(ago(2 * DAY), NOW), '2 days ago');
  assert.equal(timeAgo(ago(13 * DAY), NOW), '13 days ago');
  assert.equal(timeAgo(ago(14 * DAY), NOW), '2 weeks ago');
  assert.equal(timeAgo(ago(30 * DAY), NOW), '4 weeks ago');
  assert.match(timeAgo(ago(200 * DAY), NOW), /2026/); // an actual date once it is long ago
});
