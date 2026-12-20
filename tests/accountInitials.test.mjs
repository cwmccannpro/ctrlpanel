import test from 'node:test';
import assert from 'node:assert/strict';
import { initials, profileHeading } from '../src/lib/helpers.js';

test('profile heading abbreviates middle names without repeating punctuation', () => {
  for (const name of ['Cameron William McCann', 'Cameron W. McCann', ' Cameron  w McCann ']) {
    assert.equal(profileHeading(name), 'Cameron W. McCann');
  }
  assert.equal(profileHeading('Cameron McCann'), 'Cameron McCann');
});

test('account initials use the first, middle and family names when available', () => {
  assert.equal(initials('Cameron W McCann'), 'CWM');
  assert.equal(initials('  cameron   william  james mccann '), 'CWM');
  assert.equal(initials('Cameron McCann'), 'CM');
  assert.equal(initials('Cameron'), 'C');
});
