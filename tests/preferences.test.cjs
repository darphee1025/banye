const test = require('node:test');
const assert = require('node:assert/strict');

test('migrates old theme and outline settings without replacing existing Banye preferences', async () => {
  const values = new Map([['inkstone.theme', 'dark'], ['inkstone.outline', 'closed']]);
  global.localStorage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
  const { readPreference, writePreference } = await import('../src/preferences.js');
  assert.equal(readPreference('banye.theme', 'inkstone.theme'), 'dark');
  assert.equal(readPreference('banye.outline', 'inkstone.outline'), 'closed');
  assert.equal(values.has('inkstone.theme'), false);
  writePreference('banye.theme', 'warm');
  values.set('inkstone.theme', 'dark');
  assert.equal(readPreference('banye.theme', 'inkstone.theme'), 'warm');
  delete global.localStorage;
});
