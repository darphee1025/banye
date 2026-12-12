const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const assert = require('node:assert/strict');
app.setPath('userData', '/private/tmp/banye-toolbar-test');
let doc = { path: '/private/tmp/toolbar.md', name: 'toolbar.md', content: '# Header\n\nColor me\n\nTodo item\n', hash: 'test', baseUrl: 'file:///private/tmp/' };
async function waitFor(win, expression) {
  for (let i = 0; i < 100; i++) { if (await win.webContents.executeJavaScript(expression)) return; await new Promise(r => setTimeout(r, 50)); }
  throw new Error(`Timed out waiting for ${expression}`);
}
app.whenReady().then(async () => {
  ipcMain.handle('set-title', () => {});
  ipcMain.handle('open-path', () => doc);
  ipcMain.handle('save', (_, data) => { doc = { ...doc, content: data.content }; return doc; });
  ipcMain.handle('error', (_, message) => { throw new Error(message); });
  const win = new BrowserWindow({ width: 1100, height: 700, show: false, webPreferences: { preload: path.join(__dirname, '../electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  await win.loadFile(path.join(__dirname, '../dist/index.html'));
  await waitFor(win, "!!document.querySelector('.ProseMirror')");
  const row = await win.webContents.executeJavaScript("Array.from(document.querySelector('.topbar').children).filter(e => getComputedStyle(e).display !== 'none').map(e => Math.round(e.getBoundingClientRect().top))");
  assert.ok(Math.max(...row) - Math.min(...row) < 25, 'toolbar controls must remain on one row');
  win.webContents.send('command', 'open-path');
  await waitFor(win, "document.querySelector('.ProseMirror p')?.textContent === 'Color me'");
  await win.webContents.executeJavaScript(`(() => { const el = document.querySelector('.ProseMirror p'); const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.querySelector('.ProseMirror').focus(); })()`);
  await win.webContents.executeJavaScript(`(() => { const el = document.querySelector('#text-color'); el.value = '#ff0000'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await win.webContents.executeJavaScript(`(() => { const el = document.querySelector('#font-family'); el.value = 'serif'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await waitFor(win, "!!document.querySelector('.ProseMirror span[style]')");
  win.webContents.send('command', 'save');
  await new Promise(r => setTimeout(r, 300));
  assert.match(doc.content, /<span style="color: #ff0000; font-family: serif">Color me<\/span>/);
  win.webContents.send('command', 'open-path');
  await new Promise(r => setTimeout(r, 300));
  await waitFor(win, "!document.querySelector('#visual').hidden && !!document.querySelector('.ProseMirror span[style]')");
  const restored = await win.webContents.executeJavaScript("document.querySelector('.ProseMirror span[style]').getAttribute('style')");
  assert.match(restored, /color:.*(ff0000|255, 0, 0)/);
  assert.match(restored, /font-family: serif/);
  await win.webContents.executeJavaScript(`(() => { const el = [...document.querySelectorAll('.ProseMirror p')].find(p => p.textContent === 'Todo item'); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.querySelector('.ProseMirror').focus(); })()`);
  await new Promise(r => setTimeout(r, 100));
  await win.webContents.executeJavaScript("document.querySelector('[data-format=\"task\"]').click()");
  await waitFor(win, "!!document.querySelector('.ProseMirror li[data-item-type]') || !!document.querySelector('.ProseMirror li')");
  win.webContents.send('command', 'save'); await new Promise(r => setTimeout(r, 300));
  assert.match(doc.content, /[-*+] \[ \] Todo item/);
  await win.webContents.executeJavaScript("document.querySelector('.milkdown-task-checkbox').click()");
  win.webContents.send('command', 'save'); await new Promise(r => setTimeout(r, 300));
  assert.match(doc.content, /[-*+] \[x\] Todo item/i);
  console.log('PASS: toolbar color/font round-trip and task list');
  win.destroy(); app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
