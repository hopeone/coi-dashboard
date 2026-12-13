import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'

// 게임 주소는 루프백으로 고정합니다. 아래 port는 대시보드 접속 포트입니다.
const port = 8073
const files = new Map([['/', 'index.html'], ['/style.css','style.css'], ['/app.js','app.js']])
const types = {html:'text/html', css:'text/css', js:'text/javascript'}
createServer(async (req,res)=>{
  const fail = code => { res.writeHead(code); res.end() }
  if(req.method !== 'GET') return fail(405)
  if(req.headers.host !== '127.0.0.1:'+port || req.headers['sec-fetch-site']==='cross-site') return fail(403)
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cache-Control','no-store')
  try {
    const file = files.get(req.url)
    if(file){
      const body = await readFile(new URL(file,import.meta.url))
      res.writeHead(200,{'Content-Type':types[file.split('.')[1]]+'; charset=utf-8'})
      return res.end(body)
    }
    // 실제 화면에서 사용하는 경로만 허용하고 리디렉션과 외부 주소 전달을 차단합니다.
    if(!/^\/api\/v1\/(game-info|products(\/stats|\/sources|\/history)?|icons\/[\w.-]+)(\?[^#]*)?$/.test(req.url)) return fail(404)
    const upstream = await fetch('http://127.0.0.1:3073'+req.url,{redirect:'error',signal:AbortSignal.timeout(5000)})
    if(!upstream.ok) return fail(upstream.status)
    const icon = req.url.startsWith('/api/v1/icons/')
    const data = Buffer.from(await upstream.arrayBuffer())
    if(icon) res.setHeader('Cache-Control','private, max-age=86400')
    res.writeHead(200,{'Content-Type':icon?'image/png':'application/json'})
    res.end(data)
  } catch { fail(502) }
}).listen(port,'127.0.0.1',()=>console.log('COI Dashboard 1.0.2  http://127.0.0.1:'+port))
