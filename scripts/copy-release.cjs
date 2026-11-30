// 把单文件产物再复制一份到 release/（本地双击用）。
// 注意：scripts/ 在仓库根，路径相对 cwd（npm run 时会切到仓库根）。
const fs = require('node:fs')

fs.mkdirSync('release', { recursive: true })
fs.copyFileSync('docs/index.html', 'release/index.html')
console.log('copied docs/index.html -> release/index.html')
