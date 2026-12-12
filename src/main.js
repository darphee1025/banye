import { Editor, rootCtx, defaultValueCtx } from '@milkdown/kit/core';
import { commonmark } from '@milkdown/kit/preset/commonmark';
import { gfm, taskCheckboxPlugin } from '@milkdown/kit/preset/gfm';
import { history } from '@milkdown/kit/plugin/history';
import { listener, listenerCtx, listenerConfigCtx } from '@milkdown/kit/plugin/listener';
import { getMarkdown, replaceAll } from '@milkdown/kit/utils';
import { createOutline } from './outline.js';
import { initTheme } from './theme.js';
import { textStyleRemark, textStyleSchema, hasOtherHtml } from './text-style.js';
import { initToolbar } from './toolbar.js';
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
let replacing = false;
let busy = false;
let pendingOpen = false;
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
  outline.update(mode === 'source' ? source.value : text);
}
function setNotice(message) { $('notice').textContent = message || ''; $('notice').hidden = !message; }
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
  setNotice(mode === 'source' && risky(text) ? '文档包含扩展语法，已使用源码模式以保留原文。切换到阅读模式前请注意兼容性。' : '');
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
  if (risky(text)) {
    mode = 'source'; source.value = text; source.hidden = false; $('visual').hidden = true;
    setNotice('文档包含扩展语法，已使用源码模式以保留原文。切换到阅读模式前请注意兼容性。');
  } else {
    try { loadVisual(text); mode = 'visual'; source.hidden = true; $('visual').hidden = false; setNotice(''); }
    catch { mode = 'source'; source.value = text; source.hidden = false; $('visual').hidden = true; setNotice('无法完整解析文档，已打开源码模式。'); }
  }
  renderStatus();
}
async function save(saveAs = false) {
  const content = syncVisual();
  if (file && !saveAs && content === saved) return true;
  const result = await window.desktop.save({ filePath: file?.path, expectedHash: file?.hash, hasBom: file?.hasBom, content, saveAs });
  if (!result) return false;
  file = result; saved = content;
  let base = document.querySelector('base'); if (base) base.href = result.baseUrl;
  renderStatus();
  return true;
}
async function canDiscard() {
  if (syncVisual() === saved) return true;
  const answer = await window.desktop.confirmUnsaved();
  if (answer === 0) return save();
  return answer === 1;
}
async function run(command) {
  if (busy) {
    if (command === 'open-path') pendingOpen = true;
    return;
  }
  busy = true;
  try {
    if (command === 'save') await save();
    else if (command === 'save-as') await save(true);
    else if (command === 'toggle-source') setMode(mode === 'visual' ? 'source' : 'visual');
    else if (command === 'new' && await canDiscard()) loadDocument(null);
    else if (command === 'open' || command === 'open-path') {
      const doc = command === 'open' ? await window.desktop.open() : await window.desktop.openPath();
      const previous = file;
      if (doc && await canDiscard()) {
        // Saving the draft can supersede the copy read by the file picker.
        const justSaved = previous !== file && file?.path === doc.path;
        loadDocument(justSaved ? file : doc);
      }
    } else if (command === 'close' && await canDiscard()) await window.desktop.closeApproved();
  } catch (error) { await window.desktop.error(error?.message || String(error)); }
  finally {
    busy = false;
    if (pendingOpen) {
      pendingOpen = false;
      run('open-path');
    }
  }
}
editor = await Editor.make()
  .config(ctx => {
    ctx.set(rootCtx, $('editor'));
    ctx.set(defaultValueCtx, '');
    ctx.set(listenerConfigCtx, { debounce: 0 });
    ctx.get(listenerCtx).updated(() => { if (!replacing && mode === 'visual') { visualModified = true; renderStatus(); } });
  })
  .use(commonmark).use(gfm).use(taskCheckboxPlugin).use(history).use(listener).use(textStyleRemark).use(textStyleSchema).create();
initToolbar({ editor, source, getMode: () => mode });
source.addEventListener('input', renderStatus);
for (const id of ['new', 'open', 'save']) $(id).addEventListener('click', () => run(id));
$('toggle').addEventListener('click', () => run('toggle-source'));
window.desktop.onCommand(run);
loadDocument(null);
