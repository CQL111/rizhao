import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// 注意：手机摄像头 (getUserMedia) 与方向传感器必须运行在安全上下文。
// http://localhost 算安全，但局域网 IP 的 http 不算。
// 手机上联调请用 HTTPS：mkcert 生成证书后通过 §环境变量注入（见下方 useHttps）。
const useHttps = process.env.HTTPS === '1'

export default defineConfig({
  plugins: [react()],
  // 包含 vitest 配置，让测试直接复用这里的别名/设置
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  server: useHttps
    ? {
        https: {
          key: process.env.HTTPS_KEY,
          cert: process.env.HTTPS_CERT,
        },
      }
    : undefined,
})
