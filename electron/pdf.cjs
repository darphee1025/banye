const { BrowserWindow, WebContentsView, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const isPdf = name => /\.pdf$/i.test(name);
const readers = new Map();

async function openPdf(filePath, icon) {
  const handle = await fs.open(filePath, 'r');
  try {
    const header = Buffer.alloc(1024);
    await handle.read(header);
    if (!header.includes('%PDF-')) throw new Error('文件缺少 PDF 标识，可能已损坏。');
  } finally {
    await handle.close();
  }

  const title = path.basename(filePath) + ' — Banye';
  const win = new BrowserWindow({
    width: 1050, height: 820, minWidth: 480, minHeight: 360,
    show: false, title, icon, backgroundColor: '#303030',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, plugins: true }
  });
  const pdf = win.webContents;
  pdf.on('page-title-updated', event => event.preventDefault());
  pdf.setWindowOpenHandler(() => ({ action: 'deny' }));
  pdf.on('will-navigate', event => event.preventDefault());
  readers.set(win, { pdf, query: '', bar: null });
  win.on('closed', () => {
    const { bar } = readers.get(win);
    readers.delete(win);
    if (bar && !bar.webContents.isDestroyed()) bar.webContents.close();
  });
  try {
    await win.loadFile(filePath);
    if (!win.isDestroyed()) win.show();
  } catch (error) {
    if (!win.isDestroyed()) win.destroy();
    throw error;
  }
}

async function showFind(win) {
  const reader = readers.get(win);
  if (!reader) return;
  if (!reader.bar) {
    const bar = new WebContentsView({ webPreferences: {
      preload: path.join(__dirname, 'find-preload.cjs'), sandbox: true, contextIsolation: true
    } });
    reader.bar = bar;
    win.contentView.addChildView(bar);
    const position = () => bar.setBounds({ x: win.getContentSize()[0] - 388, y: 56, width: 372, height: 46 });
    win.on('resize', position);
    position();
    reader.pdf.on('found-in-page', (_, result) => {
      if (result.requestId === reader.requestId && result.finalUpdate)
        bar.webContents.send('matches', result.activeMatchOrdinal, result.matches);
    });
    await bar.webContents.loadFile(path.join(__dirname, 'find.html'));
  }
  if (win.isDestroyed()) return;
  reader.bar.setVisible(true);
  reader.bar.webContents.focus();
  reader.bar.webContents.send('select-query');
}

ipcMain.on('pdf-search', (event, query, action) => {
  const reader = [...readers.values()].find(item => item.bar?.webContents === event.sender);
  if (!reader || typeof query !== 'string') return;
  const { pdf, bar } = reader;
  if (action === 'close' || !query) {
    reader.query = '';
    reader.requestId = null;
    pdf.stopFindInPage('clearSelection');
    if (action === 'close') {
      bar.setVisible(false);
      pdf.focus();
    }
    return;
  }
  reader.requestId = pdf.findInPage(query, {
    forward: action !== 'previous',
    findNext: action === 'input' || reader.query !== query
  });
  reader.query = query;
});

module.exports = { isPdf, openPdf, showFind };
