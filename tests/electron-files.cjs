// Run with Electron after building. Only the native dialog choices are simulated.
const { app, BrowserWindow, dialog } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'banye-files-'));
app.setPath('userData', path.join(directory, 'profile'));
const original = path.join(directory, '读写验证.md');
const copy = path.join(directory, '副本.md');
const markdown = '# 中文标题\n\n原来的正文。\n';
fs.writeFileSync(original, markdown);

let selection = original;
const messages = [];
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selection] });
dialog.showSaveDialog = async () => ({ canceled: false, filePath: copy });
dialog.showMessageBox = async (_window, options) => {
  messages.push(options.title);
  return { response: options.cancelId ?? 0 };
};
const windowCreated = new Promise(resolve => app.once('browser-window-created', (_event, window) => resolve(window)));
require('../electron/main.cjs');

async function run() {
  const window = await windowCreated;
  const evaluate = script => window.webContents.executeJavaScript(script);
  const click = id => evaluate(`document.getElementById('${id}').click()`);
  async function until(check, description) {
    for (let i = 0; i < 150; i++) {
      if (await check()) return;
      await delay(30);
    }
    throw new Error(`Timed out: ${description}. Dialogs: ${messages.join(', ')}`);
  }
  const visibleHeading = () => evaluate("document.querySelector('#visual .ProseMirror h1')?.textContent");
  await until(() => evaluate("!!document.querySelector('#editor [contenteditable=true]')"), 'editor ready');
  await click('open');
  await until(async () => await visibleHeading() === '中文标题', 'open file in visual editor');
  await until(() => window.getTitle() === '读写验证.md — Banye', 'branded document title');
  assert.ok(await evaluate(`document.querySelector('img.brand').naturalWidth > 0 &&
    document.querySelector('img.brand').src === new URL('./banye.png', location.href).href`));
  await evaluate(`const paragraph = document.querySelector('.ProseMirror p');
    paragraph.closest('[contenteditable]').focus();
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    range.collapse(false);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);`);
  await window.webContents.insertText('新增内容');
  await click('save');
  await until(() => fs.readFileSync(original, 'utf8').includes('原来的正文。新增内容'), 'visual edit written to disk');
  await click('new');
  await until(async () => await visibleHeading() == null, 'new empty document');
  await click('open');
  await until(async () => await evaluate("document.querySelector('.ProseMirror p')?.textContent") === '原来的正文。新增内容', 'saved document reopened');

  // Extended Markdown should survive a source edit, including the original BOM and CRLF.
  const extended = path.join(directory, '扩展语法.md');
  const sourceText = '---\r\ntitle: 文档\r\n---\r\n\r\n$$x^2$$\r\n';
  fs.writeFileSync(extended, '\uFEFF' + sourceText);
  selection = extended;
  await click('open');
  await until(() => evaluate("!document.querySelector('#visual').hidden && !document.querySelector('#notice').hidden"), 'default visual mode and warning');
  await click('toggle');
  await until(() => evaluate("!document.querySelector('#source').hidden"), 'source mode');
  assert.equal(await evaluate("document.querySelector('#doc-name').textContent"), '扩展语法.md');
  await evaluate(`const input = document.getElementById('source');
    input.value += '补充说明\\n';
    input.dispatchEvent(new Event('input'));`);
  await click('save');
  const edited = '\uFEFF' + sourceText + '补充说明\r\n';
  await until(() => fs.readFileSync(extended, 'utf8') === edited, 'source edit with original encoding and newlines');
  window.webContents.send('command', 'save-as');
  await until(() => fs.existsSync(copy) && fs.readFileSync(copy, 'utf8') === edited, 'save as a new file');
  assert.deepEqual(messages, []);
  console.log('PASS: open, edit rendered Markdown, save, reopen, edit source, preserve BOM/CRLF, save as');
}

run().then(() => app.exit(0)).catch(error => { console.error(error); app.exit(1); });
app.on('quit', () => fs.rmSync(directory, { recursive: true, force: true }));
