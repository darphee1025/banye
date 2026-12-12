const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const { isText, readDocument, saveDocument } = require('./markdown.cjs');
const path = require('node:path');
const { openPdf, showFind, isPdf } = require('./pdf.cjs');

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
let pendingText = null;
const writablePaths = new Set();
let ready = false;

function openPath(filePath) {
  if (!ready) {
    startupFiles.add(filePath);
    return;
  }
  if (isPdf(filePath)) {
    openPdf(filePath, windowIcon).catch(error => dialog.showErrorBox('无法打开 PDF', error.message));
    return;
  }
  if (!isText(filePath)) return;
  pendingText = filePath;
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

function send(command) { if (win) win.webContents.send('command', command); }
function createWindow() {
  win = new BrowserWindow({ width: 1120, height: 800, minWidth: 650, minHeight: 440, title: productName, icon: windowIcon, backgroundColor: '#f7f7f4', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.loadFile(path.join(__dirname, '../dist/index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('close', event => { if (!approvedClose) { event.preventDefault(); send('close'); } });
  win.on('closed', () => { win = null; approvedClose = false; writablePaths.clear(); });
  win.webContents.once('did-finish-load', () => { if (pendingText) send('open-path'); });
}
app.on('open-file', (event, filePath) => { event.preventDefault(); openPath(filePath); });
app.whenReady().then(() => {
  if (process.platform === 'darwin' && !app.isPackaged) app.dock.setIcon(windowIcon);
  ipcMain.handle('open', chooseOpen);
  ipcMain.handle('open-path', () => {
    const selected = pendingText;
    pendingText = null;
    return openText(selected);
  });
  ipcMain.handle('save', async (event, data) => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame)
      throw new Error('只有编辑窗口可以保存文档。');
    if (data.filePath && !writablePaths.has(data.filePath)) throw new Error('请使用另存为选择文件。');
    const result = await saveDocument(win, data);
    if (result) writablePaths.add(result.path);
    return result;
  });
  ipcMain.handle('confirm-unsaved', async () => (await dialog.showMessageBox(win, { type: 'warning', buttons: ['保存', '不保存', '取消'], defaultId: 0, cancelId: 2, title: '未保存的更改', message: '是否保存当前文档的更改？', detail: '如果不保存，所做的更改将会丢失。' })).response);
  ipcMain.handle('error', (_, message) => dialog.showMessageBox(win, { type: 'error', title: '操作失败', message: String(message) }));
  ipcMain.handle('set-title', (_, { name, dirty }) => { if (win) { win.setTitle(`${dirty ? '● ' : ''}${name || '未命名'} — ${productName}`); if (process.platform === 'darwin') win.setDocumentEdited(dirty); } });
  ipcMain.handle('close-approved', () => { approvedClose = true; if (win) win.close(); });
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { label: '文件', submenu: [ { label: '新建', accelerator: 'CmdOrCtrl+N', click: () => newDocument() }, { label: '打开…', accelerator: 'CmdOrCtrl+O', click: () => openFromMenu() }, { type: 'separator' }, { label: '保存', accelerator: 'CmdOrCtrl+S', id: 'save', click: () => send('save') }, { label: '另存为…', accelerator: 'CmdOrCtrl+Shift+S', id: 'save-as', click: () => send('save-as') }, { type: 'separator' }, { role: 'close', label: '关闭' } ] },
    { label: '编辑', submenu: [ { role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, { type: 'separator' }, { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' }, { role: 'selectAll', label: '全选' }, { id: 'pdf-find', label: '在 PDF 中查找…', accelerator: 'CmdOrCtrl+F', enabled: false, click: () => showFind(BrowserWindow.getFocusedWindow()) } ] },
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
    if (isPdf(filePath) || !pendingText) openPath(filePath);
  }
  startupFiles.clear();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
