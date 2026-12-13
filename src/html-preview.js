import { htmlSchema } from '@milkdown/kit/preset/commonmark';

// Build a passive display tree. The original HTML remains the Markdown node's value.
const elements = new Set(['div', 'span', 'a', 'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'del', 'sub', 'sup', 'small', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const styles = new Set(['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'text-align', 'text-decoration', 'vertical-align', 'display', 'justify-content', 'align-items', 'gap', 'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right', 'width', 'min-width', 'max-width', 'height', 'border', 'border-collapse']);
function copySafe(node) {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.data);
  if (node.nodeType !== Node.ELEMENT_NODE || !elements.has(node.localName)) return document.createDocumentFragment();
  const result = document.createElement(node.localName);
  for (const name of ['id', 'name']) {
    const value = node.getAttribute(name);
    if (value && value.length < 256) result.setAttribute(name, value);
  }
  if (node.localName === 'a') {
    const href = node.getAttribute('href');
    if (href && !/^(?:javascript|data|vbscript):/i.test(href.trim())) result.setAttribute('href', href);
  }
  for (const name of ['colspan', 'rowspan']) {
    const value = node.getAttribute(name);
    if (value && /^\d{1,2}$/.test(value)) result.setAttribute(name, value);
  }
  for (const name of node.style) {
    const value = node.style.getPropertyValue(name);
    if (styles.has(name) && !/url\s*\(|expression\s*\(|var\s*\(|[\\@]/i.test(value)) result.style.setProperty(name, value);
  }
  for (const child of node.childNodes) result.append(copySafe(child));
  return result;
}
export const htmlPreview = htmlSchema.extendSchema(previous => ctx => {
  const schema = previous(ctx);
  return {
    ...schema,
    toDOM(node) {
      const raw = node.attrs.value;
      const wrapper = document.createElement('span');
      wrapper.className = /^\s*<(?:div|table|p|blockquote|ul|ol|pre|h[1-6])(?:\s|>)/i.test(raw) ? 'html-preview html-block' : 'html-preview';
      wrapper.dataset.type = 'html';
      wrapper.dataset.value = raw;
      wrapper.contentEditable = 'false';
      const parsed = new DOMParser().parseFromString(raw, 'text/html');
      for (const child of parsed.body.childNodes) wrapper.append(copySafe(child));
      if (!wrapper.childNodes.length && !/^<\/a\s*>$/i.test(raw.trim())) wrapper.textContent = raw;
      return wrapper;
    }
  };
});
