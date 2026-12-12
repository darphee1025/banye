import { unified } from 'unified';
import remarkParse from 'remark-parse';

const parser = unified().use(remarkParse);
function plain(node) {
  if (node.type === 'image') return node.alt || '';
  if (typeof node.value === 'string') return node.value;
  return (node.children || []).map(plain).join('');
}
export function headings(markdown) {
  const result = [];
  function walk(node) {
    if (node.type === 'heading') result.push({ level: node.depth, text: plain(node) || '（空标题）', offset: node.position?.start?.offset || 0 });
    else for (const child of node.children || []) walk(child);
  }
  walk(parser.parse(markdown));
  return result;
}
function initDivider(panel) {
  const divider = document.getElementById('outline-divider');
  const area = panel.parentElement;
  const key = 'banye.outlineWidth';
  const minimum = 120;
  let preferred = 0;
  let drag = null;
  try { preferred = Number(localStorage.getItem(key)) || 0; } catch { /* optional */ }

  function layout() {
    const maximum = Math.max(minimum, area.clientWidth - 280);
    if (preferred) {
      const width = Math.max(minimum, Math.min(maximum, preferred));
      panel.style.setProperty('--outline-width', width + 'px');
    } else {
      panel.style.removeProperty('--outline-width');
    }
    divider.setAttribute('aria-valuemin', minimum);
    divider.setAttribute('aria-valuemax', maximum);
    divider.setAttribute('aria-valuenow', panel.offsetWidth);
  }

  function remember() {
    preferred = panel.offsetWidth;
    try { localStorage.setItem(key, preferred); } catch { /* optional */ }
  }

  divider.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, start: event.clientX, width: panel.offsetWidth };
    divider.setPointerCapture(event.pointerId);
    divider.classList.add('dragging');
  });
  divider.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    preferred = Math.max(minimum, drag.width + event.clientX - drag.start);
    layout();
  });
  function finishDrag(event) {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    divider.classList.remove('dragging');
    remember();
  }
  divider.addEventListener('pointerup', finishDrag);
  divider.addEventListener('pointercancel', finishDrag);
  divider.addEventListener('lostpointercapture', finishDrag);
  divider.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    preferred = panel.offsetWidth + (event.key === 'ArrowLeft' ? -10 : 10);
    layout();
    remember();
  });
  divider.addEventListener('dblclick', () => {
    preferred = 0;
    try { localStorage.removeItem(key); } catch { /* optional */ }
    layout();
  });
  new ResizeObserver(layout).observe(area);
  return layout;
}

export function createOutline({ container, panel, toggle, visual, source, getMode }) {
  const layout = initDivider(panel);
  let visible = true;
  try { visible = localStorage.getItem('inkstone.outline') !== 'closed'; } catch { /* optional */ }
  function setVisible(value) {
    visible = value; panel.hidden = !value; toggle.setAttribute('aria-expanded', String(value));
    if (visible) layout();
    try { localStorage.setItem('inkstone.outline', value ? 'open' : 'closed'); } catch { /* optional */ }
  }
  toggle.addEventListener('click', () => setVisible(!visible));
  setVisible(visible);
  function update(markdown) {
    const entries = headings(markdown);
    const fragment = document.createDocumentFragment();
    if (!entries.length) {
      const empty = document.createElement('div'); empty.className = 'outline-empty'; empty.textContent = '标题会显示在这里'; fragment.append(empty);
    }
    entries.forEach((entry, index) => {
      const button = document.createElement('button');
      button.className = 'outline-item'; button.style.setProperty('--level', entry.level); button.textContent = entry.text;
      button.title = entry.text;
      button.addEventListener('click', () => {
        if (getMode() === 'source') {
          source.focus(); source.setSelectionRange(entry.offset, entry.offset);
          const line = source.value.slice(0, entry.offset).split('\n').length - 1;
          const lineHeight = parseFloat(getComputedStyle(source).lineHeight) || 25;
          source.scrollTop = Math.max(0, line * lineHeight - source.clientHeight / 3);
        } else {
          const target = visual.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4, .ProseMirror h5, .ProseMirror h6')[index];
          target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
      });
      fragment.append(button);
    });
    container.replaceChildren(fragment);
  }
  return { update };
}
