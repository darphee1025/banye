import { Editor, rootCtx, defaultValueCtx, editorViewCtx } from '@milkdown/kit/core';
import { commonmark } from '@milkdown/kit/preset/commonmark';
import { gfm, taskCheckboxPlugin } from '@milkdown/kit/preset/gfm';
import { history } from '@milkdown/kit/plugin/history';
import { listener, listenerCtx, listenerConfigCtx } from '@milkdown/kit/plugin/listener';
import { getMarkdown, replaceAll } from '@milkdown/kit/utils';
import { createOutline, headings } from './outline.js';
import { initTheme } from './theme.js';
import { textStyleRemark, textStyleSchema, hasOtherHtml } from './text-style.js';
import { initToolbar } from './toolbar.js';
import { htmlPreview } from './html-preview.js';
import { scriptRemarkPlugin, subscriptSchema, superscriptSchema } from './script-marks.js';
import './style.css';

// Keep app assets anchored to the app before document-relative image URLs are enabled.
for (const link of document.querySelectorAll('link[rel="stylesheet"]')) link.href = new URL(link.getAttribute('href'), location.href).href;
const brandIcon = document.querySelector('img.brand');
brandIcon.src = new URL(brandIcon.getAttribute('src'), location.href).href;
const $ = id => document.getElementById(id);
const source = $('source');
let editor;
let file = null;
let text = '';
let saved = '';
let mode = 'visual';
let visualModified = false;
let riskyOriginal = false;
let replacing = false;
let busy = false;
let pendingOpen = false;
const tabs = [];
let activeTab = null;
let outline;
initTheme($('theme'));
outline = createOutline({ container: $('outline-list'), panel: $('outline'), toggle: $('outline-toggle'), visual: $('visual'), source, getMode: () => mode });

function risky(markdown) {
  return hasOtherHtml(markdown) || /^(---\s*\n[\s\S]*?\n---\s*$|\s*(?:\$\$|:::|\[\^[^\]]+\]:)|\s*```(?:mermaid|math)\b)|(?<!\\)\$[^\n$]+\$/m.test(markdown);
}
function syncVisual() {
  if (mode === 'visual' && !visualModified) return text;
  const value = mode === 'source' ? source.value : editor.action(getMarkdown());
  // Textareas use LF even when the original document has CRLF or CR.
  const normalized = value.replace(/\r\n?/g, '\n');
  if (normalized !== text.replace(/\r\n?/g, '\n')) {
    const newline = file?.content.match(/\r\n|\r|\n/)?.[0] ?? '\n';
    text = normalized.replace(/\n/g, newline);
  }
  return text;
}
function renderStatus() {
  const dirty = syncVisual() !== saved;
  $('doc-name').textContent = `${file?.name || '未命名'}${dirty ? ' •' : ''}`;
  $('status').textContent = dirty ? '尚未保存' : (file?.path || '未命名文档');
  $('count').textContent = `${Array.from(text).length} 字符`;
  $('toggle').textContent = mode === 'visual' ? '源码模式' : '阅读 / 编辑模式';
  window.desktop.setTitle({ name: file?.name, dirty });
  if (activeTab) { activeTab.text = text; activeTab.saved = saved; activeTab.file = file; activeTab.mode = mode; }
  renderTabs();
  outline.update(mode === 'source' ? source.value : text);
}
function setNotice(message) { $('notice').textContent = message || ''; $('notice').hidden = !message; }
function updateModeNotice() {
  setNotice(mode === 'visual' && riskyOriginal ? '文档包含扩展语法，阅读和编辑模式可能无法完整显示或保留。需要保留原文时可切换到源码模式。' : '');
}
function loadVisual(content) {
  replacing = true;
  try { editor.action(replaceAll(content, true)); visualModified = false; }
  finally { replacing = false; }
}
function setMode(next, { warn = true } = {}) {
  if (next === mode) return true;
  syncVisual();
  if (next === 'visual' && risky(text) && warn && !window.confirm('此文档包含公式、HTML、脚注、图表或其他扩展语法。所见即所得模式可能无法完整保留它们，编辑并保存后可能丢失内容。仍要继续吗？')) return false;
  if (next === 'visual') {
    try { loadVisual(text); } catch (error) { window.desktop.error(`无法在阅读模式解析此文档：${error.message}`); return false; }
  } else source.value = text;
  mode = next;
  $('visual').hidden = mode !== 'visual';
  source.hidden = mode !== 'source';
  updateModeNotice();
  renderStatus();
  return true;
}
function loadDocument(doc) {
  file = doc;
  text = saved = doc?.content ?? '';
  visualModified = false;
  // Resolve relative images next to the current document, without rewriting Markdown URLs.
  let base = document.querySelector('base');
  if (!base) { base = document.createElement('base'); document.head.append(base); }
  base.href = doc?.baseUrl || location.href;
  riskyOriginal = risky(text);
  try {
    loadVisual(text); mode = 'visual'; source.hidden = true; $('visual').hidden = false;
    updateModeNotice();
  } catch {
    mode = 'source'; source.value = text; source.hidden = false; $('visual').hidden = true;
    setNotice('无法解析文档，已打开源码模式。');
  }
  renderStatus();
}
async function save(saveAs = false) {
  const content = syncVisual();
  if (file && !saveAs && content === saved) return true;
  if (mode === 'visual' && riskyOriginal && visualModified &&
      !window.confirm('此文档包含扩展语法。保存排版编辑的内容可能改变或丢失这些语法，是否继续保存？')) return false;
  const result = await window.desktop.save({ filePath: file?.path, expectedHash: file?.hash, hasBom: file?.hasBom, content, saveAs });
  if (!result) return false;
  file = result; saved = content; riskyOriginal = risky(content);
  updateModeNotice();
  let base = document.querySelector('base'); if (base) base.href = result.baseUrl;
  renderStatus();
  return true;
}
function captureTab() {
  if (!activeTab) return;
  syncVisual();
  Object.assign(activeTab, { file, text, saved, mode, visualModified, riskyOriginal,
    editorState: editor.action(ctx => ctx.get(editorViewCtx).state),
    scroll: $('workspace').scrollTop, sourceScroll: source.scrollTop,
    selectionStart: source.selectionStart, selectionEnd: source.selectionEnd });
}
function activateTab(tab) {
  if (activeTab === tab) return;
  captureTab();
  activeTab = tab;
  if (!tab.initialized) {
    loadDocument(tab.file);
    tab.initialized = true;
    return;
  }
  ({ file, text, saved, mode, visualModified, riskyOriginal } = tab);
  let base = document.querySelector('base');
  if (!base) { base = document.createElement('base'); document.head.append(base); }
  base.href = file?.baseUrl || location.href;
  replacing = true;
  try { editor.action(ctx => ctx.get(editorViewCtx).updateState(tab.editorState)); }
  finally { replacing = false; }
  source.value = text;
  source.setSelectionRange(tab.selectionStart || 0, tab.selectionEnd || 0);
  $('visual').hidden = mode !== 'visual';
  source.hidden = mode !== 'source';
  $('workspace').scrollTop = tab.scroll || 0;
  source.scrollTop = tab.sourceScroll || 0;
  updateModeNotice();
  renderStatus();
}
function renderTabs() {
  const bar = $('tabs');
  bar.replaceChildren();
  for (const tab of tabs) {
    const item = document.createElement('div');
    item.className = 'tab' + (tab === activeTab ? ' active' : '');
    const select = document.createElement('button');
    select.className = 'tab-select';
    select.textContent = (tab.file?.name || '未命名') + (tab.text !== tab.saved ? ' •' : '');
    select.title = tab.file?.path || '未命名文档';
    select.setAttribute('aria-selected', String(tab === activeTab));
    select.setAttribute('role', 'tab');
    select.addEventListener('click', () => { if (!busy) activateTab(tab); });
    const close = document.createElement('button');
    close.className = 'tab-close'; close.textContent = '×';
    close.setAttribute('aria-label', `关闭 ${tab.file?.name || '未命名'}`);
    close.addEventListener('click', () => run('close-tab', tab));
    item.append(select, close); bar.append(item);
  }
}
function addTab(doc) {
  const existing = doc && tabs.find(tab => tab.file?.path === doc.path);
  if (existing) { activateTab(existing); return; }
  if (tabs.length === 1 && activeTab && !activeTab.file && !syncVisual()) {
    tabs.splice(0, 1); activeTab = null;
  }
  const tab = { file: doc, text: doc?.content ?? '', saved: doc?.content ?? '', initialized: false };
  tabs.push(tab); activateTab(tab);
}
async function canDiscard() {
  if (syncVisual() === saved) return true;
  const answer = await window.desktop.confirmUnsaved(file?.name || '未命名');
  if (answer === 0) return save();
  return answer === 1;
}
async function closeTab(tab) {
  activateTab(tab);
  if (!await canDiscard()) return false;
  const index = tabs.indexOf(tab);
  tabs.splice(index, 1); activeTab = null;
  if (tabs.length) activateTab(tabs[Math.min(index, tabs.length - 1)]);
  else addTab(null);
  return true;
}
async function run(command, target) {
  if (busy) {
    if (command === 'open-path') pendingOpen = true;
    return;
  }
  busy = true;
  try {
    if (command === 'save') await save();
    else if (command === 'save-as') await save(true);
    else if (command === 'toggle-source') setMode(mode === 'visual' ? 'source' : 'visual');
    else if (command === 'new') { const tab = { file: null, text: '', saved: '', initialized: false }; tabs.push(tab); activateTab(tab); }
    else if (command === 'open' || command === 'open-path' || command === 'recent-open') {
      const doc = command === 'open' ? await window.desktop.open() : command === 'open-path' ? await window.desktop.openPath() : await window.desktop.recentOpen(target);
      if (doc) addTab(doc);
    } else if (command === 'close-tab') await closeTab(target);
    else if (command === 'close') {
      captureTab();
      for (const tab of [...tabs]) {
        activateTab(tab);
        if (!await canDiscard()) return;
      }
      await window.desktop.closeApproved();
    }
  } catch (error) { await window.desktop.error(error?.message || String(error)); }
  finally {
    busy = false;
    if (pendingOpen) { pendingOpen = false; run('open-path'); }
  }
}
function jumpToAnchor(fragment) {
  let id;
  try { id = decodeURIComponent(fragment.replace(/^#/, '')); } catch { id = fragment.replace(/^#/, ''); }
  if (!id) { $('workspace').scrollTop = 0; return true; }
  const root = document.querySelector('.ProseMirror');
  const slug = value => value.toLowerCase().trim().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/\s+/g, '-');
  if (mode === 'source') {
    const heading = headings(source.value).find(entry => slug(entry.text) === slug(id));
    if (!heading) return false;
    source.focus(); source.setSelectionRange(heading.offset, heading.offset);
    const line = source.value.slice(0, heading.offset).split('\n').length - 1;
    source.scrollTop = Math.max(0, line * (parseFloat(getComputedStyle(source).lineHeight) || 25) - source.clientHeight / 3);
    return true;
  }
  const candidates = [...root.querySelectorAll('[id], [name], h1, h2, h3, h4, h5, h6')];
  const target = candidates.find(node => node.id === id || node.getAttribute('name') === id) ||
    candidates.find(node => /^H[1-6]$/.test(node.tagName) && slug(node.textContent) === slug(id));
  if (!target) return false;
  target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  return true;
}
$('visual').addEventListener('click', async event => {
  const link = event.target.closest('a[href]');
  if (!link) return;
  event.preventDefault(); event.stopPropagation();
  const href = link.getAttribute('href');
  if (!href) return;
  try {
    if (href.startsWith('#')) {
      if (!jumpToAnchor(href)) throw new Error('未找到链接对应的标题或锚点：' + href);
      return;
    }
    const result = await window.desktop.followLink({ href, sourcePath: file?.path || null });
    if (result?.document) {
      addTab(result.document);
      if (result.fragment && !jumpToAnchor(result.fragment)) throw new Error('已打开文档，但未找到锚点：' + result.fragment);
    }
  } catch (error) { await window.desktop.error(error.message); }
}, true);
editor = await Editor.make()
  .config(ctx => {
    ctx.set(rootCtx, $('editor'));
    ctx.set(defaultValueCtx, '');
    ctx.set(listenerConfigCtx, { debounce: 0 });
    ctx.get(listenerCtx).updated(() => { if (!replacing && mode === 'visual') { visualModified = true; renderStatus(); } });
  })
  .use(commonmark).use(htmlPreview).use(gfm).use(scriptRemarkPlugin).use(subscriptSchema).use(superscriptSchema).use(taskCheckboxPlugin).use(history).use(listener).use(textStyleRemark).use(textStyleSchema).create();
initToolbar({ editor, source, getMode: () => mode });
source.addEventListener('input', renderStatus);
for (const id of ['new', 'open', 'save']) $(id).addEventListener('click', () => run(id));
$('toggle').addEventListener('click', () => run('toggle-source'));
$('updates').addEventListener('click', () => window.desktop.checkUpdates().catch(error => window.desktop.error(error.message)));
$('recent-close').addEventListener('click', () => $('recent-dialog').close());
$('recent').addEventListener('click', async () => {
  try {
    const entries = await window.desktop.recentList();
    const list = $('recent-list');
    list.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement('p'); empty.className = 'recent-empty'; empty.textContent = '还没有打开过文档'; list.append(empty);
    }
    for (const entry of entries) {
      const button = document.createElement('button'); button.className = 'recent-item';
      const name = document.createElement('span'); name.textContent = entry.name;
      const location = document.createElement('small'); location.textContent = entry.path;
      button.title = entry.path; button.append(name, location);
      button.addEventListener('click', () => { $('recent-dialog').close(); run('recent-open', entry.path); });
      list.append(button);
    }
    $('recent-dialog').showModal();
  } catch (error) { await window.desktop.error(error.message); }
});
window.desktop.onCommand(run);
addTab(null);
