import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 单文件构建：把 JS/CSS 全部内联进一个 HTML，双击即可打开（file:// 下也能算）。
// 注意：file:// 下浏览器会禁用摄像头与方向传感器；摄像头 AR 需在 https 下（静态托管即有）。
const stripCrossorigin = {
  name: 'strip-crossorigin',
  transformIndexHtml(html: string) {
    // 纯本地 file:// 打开时，无 CORS 校验的浏览器对 crossorigin 属性更挑剔，去掉最稳
    return html.replace(/\s+crossorigin(?=[\s>])/g, '')
  },
}

export default defineConfig({
  plugins: [react(), viteSingleFile(), stripCrossorigin],
  build: {
    outDir: 'release',
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
  },
})
