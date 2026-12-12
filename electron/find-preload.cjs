const { ipcRenderer } = require('electron');

window.addEventListener('DOMContentLoaded', () => {
  const input = document.querySelector('input');
  const count = document.querySelector('output');
  function search(action) {
    count.textContent = '';
    ipcRenderer.send('pdf-search', input.value, action);
  }
  input.oninput = event => { if (!event.isComposing) search('input'); };
  input.oncompositionend = () => search('input');
  for (const button of document.querySelectorAll('button')) {
    button.onclick = () => { search(button.id); input.focus(); };
  }
  document.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      search('close');
    }
    if (event.key === 'Enter' && event.target === input) search(event.shiftKey ? 'previous' : 'next');
  };
  ipcRenderer.on('matches', (_, current, total) => {
    count.textContent = total ? current + ' / ' + total : '无结果';
  });
  ipcRenderer.on('select-query', () => {
    input.focus();
    input.select();
    if (input.value) search('input');
  });
});
