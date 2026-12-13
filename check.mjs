import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

// 대시보드와 게임이 실행 중일 때 실제 GET 응답과 허용 경로를 검사합니다.
const base='http://127.0.0.1:8073'
const request=path=>fetch(base+path)
assert.equal((await request('/')).status,200)
assert.equal((await request('/routes')).status,404)
assert.equal((await request('/server.mjs')).status,404)
const catalog=await (await request('/api/v1/products?includeLocked=true')).json()
assert.ok(catalog.products.length)
const id=encodeURIComponent(catalog.products.find(p=>p.isUnlocked).id)
for(const path of ['stats','history','sources']){
  const result=await (await request('/api/v1/products/'+path+'?ids='+id)).json()
  assert.ok(result.products[decodeURIComponent(id)],path)
}
const html=await readFile(new URL('./index.html',import.meta.url),'utf8')
const css=await readFile(new URL('./style.css',import.meta.url),'utf8')
const js=await readFile(new URL('./app.js',import.meta.url),'utf8')
assert.match(html,/data-sort="stored"/)
assert.match(html,/data-sort="cap"/)
assert.match(css,/flex:0 0 160px/)
assert.match(js,/sortDirection/)
console.log('게임 API 및 프록시 경로 검사 통과')
