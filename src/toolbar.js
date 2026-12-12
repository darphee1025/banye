import { editorViewCtx } from '@milkdown/kit/core';
import { callCommand } from '@milkdown/kit/utils';
import { wrapInHeadingCommand, toggleStrongCommand, toggleEmphasisCommand, toggleInlineCodeCommand, toggleBulletListCommand, toggleOrderedListCommand, toggleBlockquoteCommand, createCodeBlockCommand, setLinkCommand, insertImageCommand } from '@milkdown/kit/preset/commonmark';
import { toggleTaskListCommand, toggleStrikethroughCommand, insertTableCommand } from '@milkdown/kit/preset/gfm';
import { undoCommand, redoCommand } from '@milkdown/kit/plugin/history';
import { applyTextStyle } from './text-style.js';

const commands = { bold: toggleStrongCommand, italic: toggleEmphasisCommand, strike: toggleStrikethroughCommand, code: toggleInlineCodeCommand, bullet: toggleBulletListCommand, ordered: toggleOrderedListCommand, task: toggleTaskListCommand, quote: toggleBlockquoteCommand, codeblock: createCodeBlockCommand, table: insertTableCommand, undo: undoCommand, redo: redoCommand };
const sourceWrappers = { bold: ['**', '**'], italic: ['*', '*'], strike: ['~~', '~~'], code: ['`', '`'], codeblock: ['```\n', '\n```'], table: ['\n| 标题 | 标题 |\n| --- | --- |\n| 内容 | 内容 |\n', ''] };
const sourcePrefixes = { bullet: '- ', ordered: '1. ', task: '- [ ] ', quote: '> ' };

export function initToolbar({ editor, source, getMode }) {
  const doCommand = (command, payload) => {
    const result = editor.action(callCommand(command.key, payload));
    editor.action(ctx => ctx.get(editorViewCtx).focus());
    return result;
  };
  function insertSource(before, after = '') {
    const { selectionStart: start, selectionEnd: end, value } = source;
    const selected = value.slice(start, end);
    source.setRangeText(before + selected + after, start, end, 'select');
    source.setSelectionRange(start + before.length, start + before.length + selected.length);
    source.focus(); source.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function prefixSource(prefix, replaceHeading = false) {
    const { selectionStart: start, selectionEnd: end, value } = source;
    const begin = value.lastIndexOf('\n', start - 1) + 1;
    const stopIndex = value.indexOf('\n', end);
    const stop = stopIndex < 0 ? value.length : stopIndex;
    const lines = value.slice(begin, stop).split('\n');
    const replacement = lines.map(line => prefix + (replaceHeading ? line.replace(/^ {0,3}#{1,6}\s+/, '') : line)).join('\n');
    source.setRangeText(replacement, begin, stop, 'select'); source.focus(); source.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const openDialog = type => new Promise(resolve => {
    const dialog = document.getElementById('insert-dialog');
    const url = document.getElementById('dialog-url');
    const text = document.getElementById('dialog-text');
    document.getElementById('dialog-title').textContent = type === 'image' ? '插入图片' : '插入链接';
    url.value = ''; text.value = ''; dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok' ? { url: url.value.trim(), text: text.value } : null), { once: true });
    dialog.showModal(); url.focus();
  });
  document.querySelectorAll('[data-format]').forEach(button => {
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', async () => {
      const type = button.dataset.format;
      if (type === 'link' || type === 'image') {
        const result = await openDialog(type); if (!result?.url) return;
        if (getMode() === 'source') insertSource(`${type === 'image' ? '!' : ''}[${result.text}](${result.url})`);
        else doCommand(type === 'image' ? insertImageCommand : setLinkCommand, type === 'image' ? { src: result.url, alt: result.text } : { href: result.url, text: result.text || undefined });
      } else if (getMode() === 'source') {
        if (sourceWrappers[type]) insertSource(...sourceWrappers[type]);
        else if (sourcePrefixes[type]) prefixSource(sourcePrefixes[type]);
        else if (type === 'undo' || type === 'redo') { source.focus(); document.execCommand(type); }
      } else if (commands[type]) doCommand(commands[type], type === 'table' ? { row: 3, col: 3 } : undefined);
    });
  });
  document.getElementById('heading').addEventListener('change', event => {
    const level = Number(event.target.value);
    if (getMode() === 'source') prefixSource(level ? '#'.repeat(level) + ' ' : '', true);
    else doCommand(wrapInHeadingCommand, level);
  });
  document.getElementById('text-color').addEventListener('change', event => {
    document.querySelector('.color-control').style.borderColor = event.target.value;
    if (getMode() === 'source') insertSource(`<span style="color: ${event.target.value}">`, '</span>');
    else applyTextStyle(editor, { color: event.target.value });
  });
  document.getElementById('font-family').addEventListener('change', event => {
    const font = event.target.value; if (!font) return;
    if (getMode() === 'source') insertSource(`<span style="font-family: ${font}">`, '</span>');
    else applyTextStyle(editor, { font });
    event.target.value = '';
  });
}
