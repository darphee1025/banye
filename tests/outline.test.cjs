const test = require('node:test');
const assert = require('node:assert/strict');

test('outline parses heading levels, inline formatting, and source positions', async () => {
  const { headings } = await import('../src/outline.js');
  const input = '# Title\n\n## **Bold** [link](https://example.com)\n\nSetext\n------\n';
  const items = headings(input);
  assert.deepEqual(items.map(x => [x.level, x.text]), [[1, 'Title'], [2, 'Bold link'], [2, 'Setext']]);
  assert.equal(input.slice(items[1].offset, items[1].offset + 2), '##');
});
test('outline excludes headings inside fenced code blocks', async () => {
  const { headings } = await import('../src/outline.js');
  assert.deepEqual(headings('```md\n# not a heading\n```\n\n# Actual').map(x => x.text), ['Actual']);
});
