const { dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const isText = name => /\.(md|markdown|mdown|txt)$/i.test(name);
const hash = content => crypto.createHash('sha256').update(content).digest('hex');
const utf8Bom = Buffer.from([0xef, 0xbb, 0xbf]);
function docInfo(filePath, bytes) {
  return {
    path: filePath,
    name: path.basename(filePath),
    content: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
    hash: hash(bytes),
    hasBom: bytes.subarray(0, utf8Bom.length).equals(utf8Bom),
    baseUrl: pathToFileURL(path.dirname(filePath) + path.sep).href
  };
}

async function readDocument(filePath) {
  const bytes = await fs.readFile(filePath);
  if (bytes.includes(0)) throw new Error('该文件似乎不是 UTF-8 文本。');
  return docInfo(filePath, bytes);
}
async function saveDocument(win, { filePath, content, expectedHash, hasBom = false, saveAs }) {
  if (!filePath || saveAs) {
    const result = await dialog.showSaveDialog(win, { defaultPath: filePath || '未命名.md', filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'txt'] }] });
    if (result.canceled || !result.filePath) return null;
    filePath = result.filePath;
    expectedHash = null;
  }
  if (!isText(filePath)) throw new Error('只能保存为 Markdown 或 TXT 文件。');
  const target = await fs.realpath(filePath).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return filePath;
  });
  if (!isText(target)) throw new Error('无法写入指向其他文件类型的链接。');
  const info = await fs.lstat(filePath).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (info && (!info.isFile() || info.nlink > 1)) throw new Error('请另存为普通文本文件。');
  if (expectedHash) {
    let current;
    try { current = await fs.readFile(filePath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (!current || hash(current) !== expectedHash) {
      const result = await dialog.showMessageBox(win, { type: 'warning', buttons: ['取消', '覆盖保存', '另存为…'], defaultId: 0, cancelId: 0, title: '文件已在外部更改', message: '磁盘上的文件已被修改或删除。', detail: '覆盖会替换磁盘上的版本；也可以另存为新文件。' });
      if (result.response === 0) return null;
      if (result.response === 2) return saveDocument(win, { filePath, content, hasBom, saveAs: true });
    }
  }
  const bytes = Buffer.from(hasBom ? '\uFEFF' + content : content, 'utf8');
  await fs.writeFile(filePath, bytes);
  return docInfo(filePath, bytes);
}

module.exports = { isText, readDocument, saveDocument };
