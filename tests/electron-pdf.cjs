const { app, BrowserWindow, dialog, Menu } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'banye-pdf-'));
app.setPath('userData', directory);
const file = path.join(directory, '示例 file.PDF');
const messages = [];
dialog.showOpenDialog = async () => ({ filePaths: [file] });
dialog.showSaveDialog = async () => ({ filePath: file });
dialog.showMessageBox = async (_, options) => {
  messages.push(options.message);
  return { response: 2 };
};
const editorReady = new Promise(resolve => app.once('browser-window-created', (_, win) => resolve(win)));
require('../electron/main.cjs');

async function until(condition, label) {
  for (let i = 0; i < 120; ++i) {
    if (await condition()) return;
    await delay(50);
  }
  throw new Error(label + ' ' + messages.join(' '));
}

async function run() {
  const editor = await editorReady;
  const evaluate = script => editor.webContents.executeJavaScript(script);
  await until(() => evaluate("!!document.querySelector('.ProseMirror')"), 'editor');
  const print = new BrowserWindow({ show: false });
  const html = '<title>Banye</title><p>中文文档 Alpha sharedword</p><p style="break-before:page">Beta uniquephrase sharedword</p>';
  await print.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  const bytes = await print.webContents.printToPDF({});
  fs.writeFileSync(file, bytes);
  print.destroy();
  await evaluate("document.querySelector('#toggle').click()");
  await evaluate(`const source = document.querySelector('#source');
    source.value = '我的草稿';
    source.dispatchEvent(new Event('input'));
    document.querySelector('#open').click()`);
  const getReader = () => BrowserWindow.getAllWindows().find(win => win !== editor && win.isVisible());
  await until(getReader, 'PDF window');
  const reader = getReader();
  assert.equal(await reader.webContents.executeJavaScript("document.querySelector('embed')?.type"), 'application/pdf');
  assert.equal(await reader.webContents.executeJavaScript("typeof window.desktop"), 'undefined');
  const menu = Menu.getApplicationMenu();
  await until(() => menu.getMenuItemById('pdf-find').enabled, 'reader menu');
  assert.equal(menu.getMenuItemById('save').enabled, false);
  await delay(800);
  menu.getMenuItemById('pdf-find').click();
  await until(() => reader.contentView.children.length, 'find toolbar');
  const bar = reader.contentView.children[0].webContents;
  await until(() => bar.executeJavaScript("!!document.querySelector('input')"), 'find input');
  await until(() => bar.executeJavaScript("document.activeElement === document.querySelector('input')"), 'search focus');
  await bar.insertText('uniquephrase');
  const count = () => bar.executeJavaScript("document.querySelector('output').textContent");
  await until(async () => (await count()).includes('/'), 'page 2 search');
  assert.equal(await count(), '1 / 1');
  await bar.executeJavaScript("document.querySelector('input').select()");
  await bar.insertText('sharedword');
  await until(async () => (await count()).endsWith('/ 2'), 'two matches');
  const first = await count();
  await bar.executeJavaScript("document.querySelector('#next').click()");
  await until(async () => {
    const next = await count();
    return next.endsWith('/ 2') && next !== first;
  }, 'next result');
  await bar.executeJavaScript("document.querySelector('#previous').click()");
  await until(async () => await count() === first, 'previous result');
  await bar.executeJavaScript("document.querySelector('#close').click()");
  reader.close();
  await until(() => reader.isDestroyed(), 'close PDF');
  assert.equal(await evaluate("source.value"), '我的草稿');
  assert.deepEqual(messages, []);
  editor.webContents.send('command', 'save-as');
  await until(() => messages.some(message => message.includes('只能保存')), 'protect PDF');
  assert.deepEqual(fs.readFileSync(file), bytes);
  console.log('PASS: PDF reader, search, isolated window, unsaved draft, file protection');
}
run().then(() => app.exit(0)).catch(error => { console.error(error); app.exit(1); });
app.on('quit', () => fs.rmSync(directory, { recursive: true, force: true }));
