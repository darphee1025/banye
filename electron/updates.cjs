const RELEASE_API = 'https://api.github.com/repos/darphee1025/banye/releases/latest';
const RELEASE_PAGE = 'https://github.com/darphee1025/banye/releases';

function parseVersion(value) {
  const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(value);
  if (!match) throw new Error('无法识别版本号：' + value);
  const numbers = match.slice(1, 4).map(Number);
  if (numbers.some(n => !Number.isSafeInteger(n))) throw new Error('版本号超出范围。');
  return { numbers, pre: match[4]?.split('.') || [] };
}
function compareVersions(left, right) {
  const a = parseVersion(left); const b = parseVersion(right);
  for (let i = 0; i < 3; i++) if (a.numbers[i] !== b.numbers[i]) return a.numbers[i] > b.numbers[i] ? 1 : -1;
  if (!a.pre.length || !b.pre.length) return a.pre.length === b.pre.length ? 0 : a.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    if (a.pre[i] === undefined) return -1;
    if (b.pre[i] === undefined) return 1;
    if (a.pre[i] === b.pre[i]) continue;
    const an = /^\d+$/.test(a.pre[i]); const bn = /^\d+$/.test(b.pre[i]);
    if (an && bn) return BigInt(a.pre[i]) > BigInt(b.pre[i]) ? 1 : -1;
    if (an !== bn) return an ? -1 : 1;
    return a.pre[i] > b.pre[i] ? 1 : -1;
  }
  return 0;
}
async function checkForUpdates(currentVersion, fetchRelease) {
  let response;
  try {
    response = await fetchRelease(RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(10000)
    });
  } catch (error) {
    throw new Error('无法连接 GitHub，请检查网络后重试。');
  }
  if (response.status === 404) throw new Error('找不到正式发布版本，或版本信息暂时不可访问。');
  if (!response.ok) throw new Error(`GitHub 返回 HTTP ${response.status}，请稍后重试。`);
  const release = await response.json();
  if (typeof release.tag_name !== 'string' || release.draft || release.prerelease) throw new Error('获取的发布版本信息无效。');
  const comparison = compareVersions(release.tag_name, currentVersion);
  return { currentVersion, latestVersion: release.tag_name.replace(/^v/, ''), updateAvailable: comparison > 0,
    releaseUrl: RELEASE_PAGE + '/tag/' + encodeURIComponent(release.tag_name) };
}
module.exports = { checkForUpdates, compareVersions };
