import { defineConfig } from 'astro/config'

export default defineConfig({
  output: 'static',
  devToolbar: { enabled: false },
  vite: {
    server: {
      proxy: {
        '^/api/web/v1/(?:status|launcher|changelog|auth/(?:exchange|login|logout)|me/(?:profile|stats|name|password|avatar)|assets/avatar/[a-f0-9]{32}\\.(?:png|jpg|gif))(?:\\?|$)': {
          target: 'http://127.0.0.1:8080',
          changeOrigin: true,
          proxyTimeout: 6000
        }
      }
    }
  }
})
