import { defineConfig } from 'astro/config'

export default defineConfig({
  output: 'static',
  devToolbar: { enabled: false },
  vite: {
    server: {
      proxy: {
        '^/api/web/v1/(?:status|launcher|live|lobbies|results|rankings|leaderboards|assets/club/[1-9][0-9]{0,6}\\.png)(?:\\?|$)': {
          target: 'http://127.0.0.1:8080',
          changeOrigin: true,
          proxyTimeout: 6000
        }
      }
    }
  }
})
