import { editorViewCtx } from '@milkdown/kit/core';
import { $markSchema, $remark } from '@milkdown/kit/utils';

const COLORS = /^#[0-9a-f]{6}$/i;
const FONTS = new Set(['sans-serif', 'serif', 'monospace']);
function validStyle(style) {
  const result = { color: null, font: null };
  for (const part of style.split(';').map(x => x.trim()).filter(Boolean)) {
    const match = /^(color|font-family):\s*([\w#-]+)$/.exec(part);
    if (!match) return null;
    if (match[1] === 'color' && COLORS.test(match[2])) result.color = match[2].toLowerCase();
    else if (match[1] === 'font-family' && FONTS.has(match[2])) result.font = match[2];
    else return null;
  }
  return result.color || result.font ? result : null;
}
function openSpan(value) {
  const match = /^<span style="([^"]+)">$/.exec(value || '');
  return match ? validStyle(match[1]) : null;
}
function styleString(attrs) {
  return [attrs.color && COLORS.test(attrs.color) ? `color: ${attrs.color}` : '', attrs.font && FONTS.has(attrs.font) ? `font-family: ${attrs.font}` : ''].filter(Boolean).join('; ');
}
// Only our restricted spans are treated as WYSIWYG formatting. Everything else
// remains HTML and therefore triggers the source-mode safety warning.
export function hasOtherHtml(markdown) {
  const matches = [...markdown.matchAll(/<[^>]*>/g)];
  let depth = 0;
  for (const match of matches) {
    if (openSpan(match[0])) depth++;
    else if (match[0] === '</span>' && depth) depth--;
    else return true;
  }
  return depth !== 0;
}
function convert(parent) {
  if (!parent.children) return;
  for (const child of parent.children) convert(child);
  const original = parent.children;
  const root = [];
  const stack = [{ children: root }];
  for (const node of original) {
    const attrs = node.type === 'html' && openSpan(node.value);
    if (attrs) stack.push({ children: [], opening: node, attrs });
    else if (node.type === 'html' && node.value === '</span>' && stack.length > 1) {
      const frame = stack.pop();
      stack.at(-1).children.push({ type: 'inkStyle', ...frame.attrs, children: frame.children });
    } else stack.at(-1).children.push(node);
  }
  while (stack.length > 1) {
    const frame = stack.pop(); stack.at(-1).children.push(frame.opening, ...frame.children);
  }
  parent.children = root;
}
function inkStyleRemark() {
  const data = this.data();
  const extensions = data.toMarkdownExtensions || (data.toMarkdownExtensions = []);
  extensions.push({ handlers: { inkStyle(node, _parent, state, info) {
    const style = styleString(node);
    return `<span style="${style}">${state.containerPhrasing(node, info)}</span>`;
  } } });
  return tree => convert(tree);
}
export const textStyleRemark = $remark('inkTextStyle', () => inkStyleRemark);
export const textStyleSchema = $markSchema('inkTextStyle', () => ({
  attrs: { color: { default: null }, font: { default: null } },
  parseDOM: [{ tag: 'span[style]', getAttrs: element => validStyle(element.getAttribute('style')) || false }],
  toDOM: mark => ['span', { style: styleString(mark.attrs) }, 0],
  parseMarkdown: { match: node => node.type === 'inkStyle', runner: (state, node, type) => { state.openMark(type, { color: node.color || null, font: node.font || null }); state.next(node.children); state.closeMark(type); } },
  toMarkdown: { match: mark => mark.type.name === 'inkTextStyle', runner: (state, mark) => { state.withMark(mark, 'inkStyle', undefined, { color: mark.attrs.color, font: mark.attrs.font }); } }
}));
export function applyTextStyle(editor, patch) {
  editor.action(ctx => {
    const view = ctx.get(editorViewCtx);
    const { state } = view;
    const type = textStyleSchema.type(ctx);
    const previous = type.isInSet(state.storedMarks || state.selection.$from.marks());
    const attrs = { color: previous?.attrs.color || null, font: previous?.attrs.font || null, ...patch };
    const mark = type.create(attrs);
    const { from, to, empty } = state.selection;
    view.dispatch(empty ? state.tr.addStoredMark(mark) : state.tr.addMark(from, to, mark));
    view.focus();
  });
}
