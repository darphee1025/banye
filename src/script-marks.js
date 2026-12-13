import { $markSchema, $remark } from '@milkdown/kit/utils';

function convert(parent) {
  if (!parent.children) return;
  for (const child of parent.children) convert(child);
  const root = [];
  const stack = [{ children: root }];
  for (const node of parent.children) {
    const opening = node.type === 'html' && /^<(sub|sup)>$/i.exec(node.value);
    const closing = node.type === 'html' && /^<\/(sub|sup)>$/i.exec(node.value);
    if (opening) stack.push({ tag: opening[1].toLowerCase(), opening: node, children: [] });
    else if (closing && stack.length > 1 && stack.at(-1).tag === closing[1].toLowerCase()) {
      const frame = stack.pop();
      stack.at(-1).children.push({ type: frame.tag === 'sub' ? 'banyeSub' : 'banyeSup', children: frame.children });
    } else stack.at(-1).children.push(node);
  }
  while (stack.length > 1) {
    const frame = stack.pop(); stack.at(-1).children.push(frame.opening, ...frame.children);
  }
  parent.children = root;
}
function scriptRemark() {
  const data = this.data();
  const extensions = data.toMarkdownExtensions || (data.toMarkdownExtensions = []);
  const handler = tag => (node, _parent, state, info) => `<${tag}>${state.containerPhrasing(node, info)}</${tag}>`;
  extensions.push({ handlers: { banyeSub: handler('sub'), banyeSup: handler('sup') } });
  return tree => convert(tree);
}
export const scriptRemarkPlugin = $remark('banyeScript', () => scriptRemark);
function scriptSchema(name, tag, markdownType) {
  return $markSchema(name, () => ({
    parseDOM: [{ tag }],
    toDOM: () => [tag, 0],
    parseMarkdown: { match: node => node.type === markdownType, runner: (state, node, type) => { state.openMark(type); state.next(node.children); state.closeMark(type); } },
    toMarkdown: { match: mark => mark.type.name === name, runner: (state, mark) => state.withMark(mark, markdownType) }
  }));
}
export const subscriptSchema = scriptSchema('banyeSubscript', 'sub', 'banyeSub');
export const superscriptSchema = scriptSchema('banyeSuperscript', 'sup', 'banyeSup');
