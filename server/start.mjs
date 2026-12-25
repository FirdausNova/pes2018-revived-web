import { createServer } from 'node:http'
import { adminMiddleware } from './admin.mjs'
const middleware = adminMiddleware()
createServer((req, res) =>
  middleware(req, res, () => {
    res.writeHead(404)
    res.end()
  })
).listen(Number(process.env.REVIVED_ADMIN_PORT || 4324), '127.0.0.1')
