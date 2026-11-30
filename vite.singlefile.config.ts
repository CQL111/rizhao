import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// 单文件构建：把 JS/CSS 全部内联进一个 HTML，输出到 docs/。
// - docs/index.html + docs/.nojekyll：GitHub Pages 的发布目录（source = main /docs）
// - 构建后由 npm 脚本再复制一份到 release/ 供本地双击
// file:// 下浏览器禁用摄像头/传感器；摄像头 AR 需 https（Pages 即是）。
const stripCrossorigin = {
  name: 'strip-crossorigin',
  transformIndexHtml(html: string) {
    return html.replace(/\s+crossorigin(?=[\s>])/g, '')
  },
}

// 关掉 Jekyll：静态单文件站点不需要它，且避免其忽略某些路径
const emitNojekyll = {
  name: 'emit-nojekyll',
  closeBundle() {
    writeFileSync(resolve(__dirname, 'docs/.nojekyll'), '')
  },
}

export default defineConfig({
  plugins: [react(), viteSingleFile(), stripCrossorigin, emitNojekyll],
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
  },
})
