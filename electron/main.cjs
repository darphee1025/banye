const { app, BrowserWindow, dialog, ipcMain, Menu, shell, net } = require('electron');
const { isText, readDocument, saveDocument } = require('./markdown.cjs');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');
const { openPdf, showFind, isPdf } = require('./pdf.cjs');
const { createRecentFiles } = require('./recent.cjs');
const { checkForUpdates } = require('./updates.cjs');

const { existsSync } = require('node:fs');
const { productName } = require('../package.json');

const windowIcon = path.join(__dirname, '../dist/banye.png');
// Keep the existing theme and outline settings when upgrading from Inkstone.
const appData = app.getPath('appData');
const oldProfile = path.join(appData, 'inkstone-md');
if (app.getPath('userData') === path.join(appData, productName) && existsSync(oldProfile) && !existsSync(app.getPath('userData'))) {
  app.setPath('userData', oldProfile);
  app.setPath('sessionData', oldProfile);
}
const { mkdirSync, accessSync, constants } = require('node:fs');

// The portable launcher runs the app from TEMP and supplies the EXE's original directory.
if (process.platform === 'win32' && app.isPackaged && process.env.PORTABLE_EXECUTABLE_DIR) {
  const profile = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'Banye-Data');
  try {
    mkdirSync(profile, { recursive: true });
    accessSync(profile, constants.W_OK);
    app.setPath('userData', profile);
    app.setPath('sessionData', profile);
  } catch (error) {
    dialog.showErrorBox('无法打开便携版设置目录', `请将便携版放到可写的文件夹后重试。\n${profile}\n${error.message}`);
    app.exit(1);
  }
}

let win;
let approvedClose = false;
const startupFiles = new Set();
const pendingText = [];
const writablePaths = new Set();
let ready = false;
let recentFiles;

function openPath(filePath) {
  if (!ready) {
    startupFiles.add(filePath);
    return;
  }
  if (isPdf(filePath)) {
    openPdf(filePath, windowIcon).then(() => recentFiles.remember(filePath)).catch(error => dialog.showErrorBox('无法打开 PDF', error.message));
    return;
  }
  if (!isText(filePath)) return;
  pendingText.push(filePath);
  if (!win) createWindow();
  else {
    win.show();
    if (!win.webContents.isLoadingMainFrame()) send('open-path');
  }
}

async function openText(filePath) {
  if (!filePath) return null;
  const doc = await readDocument(filePath);
  writablePaths.add(filePath);
  await recentFiles.remember(filePath);
  return doc;
}

async function pickFile() {
  const result = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow() || win, {
    properties: ['openFile'],
    filters: [
      { name: 'Markdown / PDF', extensions: ['md', 'markdown', 'mdown', 'txt', 'pdf'] },
      { name: 'PDF', extensions: ['pdf'] },
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'txt'] }
    ]
  });
  if (result.canceled) return null;
  return result.filePaths[0];
}

async function chooseOpen() {
  const filePath = await pickFile();
  if (!filePath) return null;
  if (isPdf(filePath)) {
    await openPdf(filePath, windowIcon);
    await recentFiles.remember(filePath);
    return null;
  }
  if (!isText(filePath)) throw new Error('请选择 Markdown、TXT 或 PDF 文件。');
  return openText(filePath);
}

async function openFromMenu() {
  try {
    const selected = await pickFile();
    if (selected) openPath(selected);
  } catch (error) {
    dialog.showErrorBox('无法打开文档', error.message);
  }
}

function newDocument() {
  if (!win) return createWindow();
  win.show();
  send('new');
}

let updateCheckInProgress = false;
async function showUpdateCheck() {
  if (updateCheckInProgress) return;
  updateCheckInProgress = true;
  const parent = BrowserWindow.getFocusedWindow() || win;
  try {
    const result = await checkForUpdates(app.getVersion(), (url, options) => net.fetch(url, options));
    const message = result.updateAvailable ? `发现新版本 ${result.latestVersion}` : '没有发现更高的正式版本';
    const options = { type: 'info', title: '检查更新', message,
      detail: `当前版本：${result.currentVersion}\n最新正式版本：${result.latestVersion}`,
      buttons: result.updateAvailable ? ['前往下载页面', '关闭'] : ['关闭'], defaultId: 0, cancelId: result.updateAvailable ? 1 : 0 };
    const choice = parent ? await dialog.showMessageBox(parent, options) : await dialog.showMessageBox(options);
    if (result.updateAvailable && choice.response === 0) await shell.openExternal(result.releaseUrl);
  } catch (error) {
    const options = { type: 'error', title: '检查更新失败', message: error.message, detail: '请稍后再次检查。' };
    if (parent) await dialog.showMessageBox(parent, options); else await dialog.showMessageBox(options);
  } finally { updateCheckInProgress = false; }
}
function send(command) { if (win) win.webContents.send('command', command); }
function createWindow() {
  win = new BrowserWindow({ width: 1120, height: 800, minWidth: 650, minHeight: 440, title: productName, icon: windowIcon, backgroundColor: '#f7f7f4', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.loadFile(path.join(__dirname, '../dist/index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('close', event => { if (!approvedClose) { event.preventDefault(); send('close'); } });
  win.on('closed', () => { win = null; approvedClose = false; writablePaths.clear(); });
  win.webContents.once('did-finish-load', () => { if (pendingText.length) send('open-path'); });
}
if (app.isPackaged && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_, args) => {
  for (const arg of args.slice(1)) {
    if (!arg.startsWith('-') && (isText(arg) || isPdf(arg))) openPath(path.resolve(arg));
  }
  if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
});
app.on('open-file', (event, filePath) => { event.preventDefault(); openPath(filePath); });
app.whenReady().then(() => {
  if (process.platform === 'darwin' && !app.isPackaged) app.dock.setIcon(windowIcon);
  recentFiles = createRecentFiles(app.getPath('userData'));
  ipcMain.handle('recent-list', event => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('无权读取历史记录。');
    return recentFiles.list().map(filePath => ({ path: filePath, name: path.basename(filePath) }));
  });
  ipcMain.handle('recent-open', async (event, filePath) => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame || !recentFiles.list().includes(filePath)) throw new Error('无法打开该历史记录。');
    if (isPdf(filePath)) { await openPdf(filePath, windowIcon); await recentFiles.remember(filePath); return null; }
    if (!isText(filePath)) throw new Error('无法打开该文档类型。');
    try { return await openText(filePath); }
    catch (error) { if (error.code === 'ENOENT') throw new Error('文件不存在或已被移动：' + filePath); throw error; }
  });
  ipcMain.handle('follow-link', async (event, { href, sourcePath }) => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('无法打开链接。');
    if (typeof href !== 'string' || href.length > 8192) throw new Error('无效的链接。');
    if (/^https?:/i.test(href)) {
      const url = new URL(href);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('不支持的链接类型。');
      await shell.openExternal(url.href);
      return null;
    }
    if (!sourcePath || !writablePaths.has(sourcePath)) throw new Error('请先保存文档，再打开相对路径链接。');
    const url = new URL(href, pathToFileURL(sourcePath));
    if (url.protocol !== 'file:') throw new Error('不支持的链接类型。');
    const fragment = url.hash;
    url.hash = ''; url.search = '';
    const target = fileURLToPath(url);
    if (isPdf(target)) { await openPdf(target, windowIcon); await recentFiles.remember(target); return null; }
    if (!isText(target)) throw new Error('本地链接仅支持 Markdown、TXT 和 PDF 文档。');
    return { document: await openText(target), fragment };
  });
  ipcMain.handle('check-updates', event => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('无法检查更新。');
    return showUpdateCheck();
  });
  ipcMain.handle('open', chooseOpen);
  ipcMain.handle('open-path', () => {
    const selected = pendingText.shift();
    if (pendingText.length) setImmediate(() => send('open-path'));
    return openText(selected);
  });
  ipcMain.handle('save', async (event, data) => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame)
      throw new Error('只有编辑窗口可以保存文档。');
    if (data.filePath && !writablePaths.has(data.filePath)) throw new Error('请使用另存为选择文件。');
    const result = await saveDocument(win, data);
    if (result) { writablePaths.add(result.path); await recentFiles.remember(result.path); }
    return result;
  });
  ipcMain.handle('confirm-unsaved', async (_, name) => (await dialog.showMessageBox(win, { type: 'warning', buttons: ['保存', '不保存', '取消'], defaultId: 0, cancelId: 2, title: '未保存的更改', message: `是否保存“${name || '未命名'}”的更改？`, detail: '如果不保存，所做的更改将会丢失。' })).response);
  ipcMain.handle('error', (_, message) => dialog.showMessageBox(win, { type: 'error', title: '操作失败', message: String(message) }));
  ipcMain.handle('set-title', (_, { name, dirty }) => { if (win) { win.setTitle(`${dirty ? '● ' : ''}${name || '未命名'} — ${productName}`); if (process.platform === 'darwin') win.setDocumentEdited(dirty); } });
  ipcMain.handle('close-approved', () => { approvedClose = true; if (win) win.close(); });
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { label: '文件', submenu: [ { label: '新建', accelerator: 'CmdOrCtrl+N', click: () => newDocument() }, { label: '打开…', accelerator: 'CmdOrCtrl+O', click: () => openFromMenu() }, { type: 'separator' }, { label: '保存', accelerator: 'CmdOrCtrl+S', id: 'save', click: () => send('save') }, { label: '另存为…', accelerator: 'CmdOrCtrl+Shift+S', id: 'save-as', click: () => send('save-as') }, { type: 'separator' }, { role: 'close', label: '关闭' } ] },
    { label: '编辑', submenu: [ { role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, { type: 'separator' }, { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' }, { role: 'selectAll', label: '全选' }, { id: 'pdf-find', label: '在 PDF 中查找…', accelerator: 'CmdOrCtrl+F', enabled: false, click: () => showFind(BrowserWindow.getFocusedWindow()) } ] },
    { label: '帮助', submenu: [{ label: '检查更新…', click: () => showUpdateCheck() }] },
    { label: '视图', submenu: [{ label: '切换源码模式', accelerator: 'CmdOrCtrl+/', id: 'toggle-source', click: () => send('toggle-source') }, { type: 'separator' }, { role: 'resetZoom', label: '实际大小' }, { role: 'zoomIn', label: '放大' }, { role: 'zoomOut', label: '缩小' }, { role: 'togglefullscreen', label: '全屏' }] }
  ];
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
  app.on('browser-window-focus', (_, focused) => {
    for (const id of ['save', 'save-as', 'toggle-source']) menu.getMenuItemById(id).enabled = focused === win;
    menu.getMenuItemById('pdf-find').enabled = focused !== win;
  });
  const args = process.argv.slice(app.isPackaged ? 1 : 2);
  const files = startupFiles;
  for (const arg of args) {
    if (!arg.startsWith('-') && (isText(arg) || isPdf(arg))) files.add(path.resolve(arg));
  }
  ready = true;
  if (!files.size) createWindow();
  for (const filePath of files) {
    openPath(filePath);
  }
  startupFiles.clear();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
