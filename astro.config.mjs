import { defineConfig } from 'astro/config'
import { adminMiddleware } from './server/admin.mjs'

export default defineConfig({
  output: 'static',
  devToolbar: { enabled: false },
  vite: {
    plugins: [
      {
        name: 'revived-local-editor',
        configureServer(server) {
          server.middlewares.use(adminMiddleware({ dev: true }))
        }
      }
    ]
  }
})
