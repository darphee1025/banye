const test = require('node:test');
const assert = require('node:assert/strict');
const { compareVersions, checkForUpdates } = require('../electron/updates.cjs');

test('compares stable and prerelease semantic versions numerically', () => {
  assert.equal(compareVersions('v0.10.0', '0.9.9'), 1);
  assert.equal(compareVersions('0.2.1', '0.2.1'), 0);
  assert.equal(compareVersions('1.0.0-rc.2', '1.0.0-rc.10'), -1);
  assert.equal(compareVersions('1.0.0', '1.0.0-rc.1'), 1);
  assert.throws(() => compareVersions('latest', '0.2.1'));
});
test('checks official release and builds a trusted release URL', async () => {
  const result = await checkForUpdates('0.2.1', async url => {
    assert.equal(url, 'https://api.github.com/repos/darphee1025/banye/releases/latest');
    return { ok: true, json: async () => ({ tag_name: 'v0.3.0', html_url: 'https://evil.example/' }) };
  });
  assert.equal(result.updateAvailable, true);
  assert.equal(result.releaseUrl, 'https://github.com/darphee1025/banye/releases/tag/v0.3.0');
});
test('handles current version, missing release and network errors', async () => {
  assert.equal((await checkForUpdates('0.2.1', async () => ({ ok: true, json: async () => ({ tag_name: 'v0.2.1' }) }))).updateAvailable, false);
  await assert.rejects(checkForUpdates('0.2.1', async () => ({ ok: false, status: 404 })), /找不到/);
  await assert.rejects(checkForUpdates('0.2.1', async () => { throw Error('offline'); }), /无法连接/);
  await assert.rejects(checkForUpdates('0.2.1', async () => ({ ok: true, json: async () => ({ tag_name: 'v1.0.0', prerelease: true }) })), /无效/);
});
