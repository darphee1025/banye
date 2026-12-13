const fs = require('node:fs');
const path = require('node:path');

function createRecentFiles(profileDirectory) {
  const storage = path.join(profileDirectory, 'recent-documents.json');
  let files = [];
  try {
    const data = JSON.parse(fs.readFileSync(storage, 'utf8'));
    if (Array.isArray(data)) files = data.filter(value => typeof value === 'string' && path.isAbsolute(value)).slice(0, 20);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Cannot read recent documents:', error.message);
  }
  let writes = Promise.resolve();
  function remember(file) {
    const key = process.platform === 'win32' ? file.toLowerCase() : file;
    files = [file, ...files.filter(item => (process.platform === 'win32' ? item.toLowerCase() : item) !== key)].slice(0, 20);
    const snapshot = JSON.stringify(files, null, 2);
    writes = writes.catch(() => {}).then(async () => {
      await fs.promises.mkdir(profileDirectory, { recursive: true });
      const temporary = storage + '.tmp';
      await fs.promises.writeFile(temporary, snapshot, 'utf8');
      await fs.promises.rename(temporary, storage);
    }).catch(error => console.error('Cannot save recent documents:', error.message));
    return writes;
  }
  return { list: () => [...files], remember };
}
module.exports = { createRecentFiles };
