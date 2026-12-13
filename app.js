const $ = id => document.getElementById(id)
const kinds = {countable:'개별',loose:'벌크',fluid:'유체',molten:'용융',virtual:'가상'}
for(const [id,name] of Object.entries(kinds)) $('kind').add(new Option(name,id))
// 부족 경고 기준(게임 개월). 기본 갱신 초와 선택지는 index.html의 interval에서 수정합니다.
const warningMonths = 1
document.getElementById('threshold').textContent=warningMonths
const fields = ['kind','order','stars','locked','zero','interval','query','fontSize']
let prefs = {}
try { prefs = JSON.parse(localStorage.getItem('coi-v1')) || {} } catch {}
const pins = new Set(Array.isArray(prefs.pins)?prefs.pins:[])
let data = [], session, selected, timer, busy = false, revision = 0
// 글자 크기는 화면 배율만 조정하고, 표의 데이터 처리·레이아웃 구조에는 영향을 주지 않습니다.
function applyFontSize(){ document.body.dataset.fontSize=$('fontSize').value }
applyFontSize()
// 상단 메뉴의 기존 정렬 이름을 실제 데이터 필드와 연결합니다. low는 quantity의 오름차순입니다.
const sortField = {name:'name',quantity:'quantity',low:'quantity',stored:'stored',cap:'cap',prod:'prod',use:'use',net:'net',eta:'eta',ratio:'ratio'}
const defaultDirection = order => ['name','low','eta'].includes(order)?'asc':'desc'
let sortKey = sortField[prefs.order] || prefs.sortKey || 'name'
let sortDirection = prefs.sortDirection==='asc'||prefs.sortDirection==='desc'?prefs.sortDirection:defaultDirection(prefs.order||'name')
function saveSort(){
  prefs.sortKey=sortKey
  prefs.sortDirection=sortDirection
  prefs.order=sortKey==='quantity'?(sortDirection==='asc'?'low':'quantity'):sortKey
  $('order').value=prefs.order
}
function setSortFromMenu(){
  sortKey=sortField[$('order').value]||'name'
  sortDirection=defaultDirection($('order').value)
  saveSort()
}
for(const id of fields){
  const el = $(id), key = el.type==='checkbox'?'checked':'value'
  if(typeof prefs[id]===typeof el[key] && (!el.options || [...el.options].some(o=>o.value===prefs[id]))) el[key]=prefs[id]
  el.oninput=()=>{
    prefs[id]=el[key]
    save()
    if(id==='interval') schedule()
    else if(id==='fontSize') applyFontSize()
    else if(id==='order') { setSortFromMenu(); render() }
    else render()
  }
}
applyFontSize()
function save(){
  try { localStorage.setItem('coi-v1',JSON.stringify({...prefs,pins:[...pins]})) }
  catch { $('time').title='환경설정 저장 실패' }
}
$('full').onclick=async()=>{
  try { await (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()) }
  catch { alert('브라우저에서 전체 화면을 허용해 주세요.') }
}
document.onfullscreenchange=()=> $('full').textContent=document.fullscreenElement?'화면 복원':'전체 화면'
const valid = Number.isFinite
const num = n => valid(n)?n.toLocaleString('ko-KR',{maximumFractionDigits:2}):'—'
const esc = s => String(s??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon = p => '<img loading="lazy" alt="" src="/api/v1/icons/'+encodeURIComponent(p.id)+'?v='+encodeURIComponent(session)+'">'
async function get(path){
  const r=await fetch('/api/v1/'+path,{signal:AbortSignal.timeout(7000)})
  if(!r.ok) throw Error(r.status)
  return r.json()
}
// 통계 배열의 두 번째 값이 완료된 지난달입니다. 결측값과 실제 0을 구분합니다.
function resource(p,s){
  const {quantity,stored,storageCapacity:cap}=s||{}
  const prod=s?.produced?.[1], use=s?.consumed?.[1]
  const net=valid(prod)&&valid(use)?prod-use:null
  const eta=valid(quantity)&&net<0?quantity/-net:null
  const ratio=valid(stored)&&valid(cap)&&cap>0?stored/cap*100:null
  const danger=valid(eta)&&eta<=warningMonths
  return {...p,quantity,stored,cap,prod,use,net,eta,ratio,danger}
}
function schedule(){
  clearTimeout(timer)
  timer=setTimeout(refresh,Number($('interval').value)*1000)
}
async function refresh(){
  if(busy) return
  busy=true
  try {
    const [g,c]=await Promise.all([get('game-info'),get('products?includeLocked=true')])
    // 기본 통계는 연구된 자원만 반환하므로 전체 ID를 나눠 요청합니다.
    const stats={}
    for(let i=0;i<c.products.length;i+=60){
      const ids=c.products.slice(i,i+60).map(p=>encodeURIComponent(p.id))
      const result=await get('products/stats?ids='+ids.join(','))
      if(!result.products) throw Error()
      Object.assign(stats,result.products)
    }
    const next=c.products.map(p=>resource(p,stats[p.id]))
    if(!next.length || !g.sessionId) throw Error()
    if(session!==g.sessionId){ selected=null; $('detail').replaceChildren() }
    session=g.sessionId
    data=next
    $('game').textContent=(g.date??'—')+(g.isPaused?' · 일시 정지':'')
    $('time').textContent='마지막 갱신 '+new Date().toLocaleTimeString('ko-KR',{hour12:false})
    $('status').textContent='● 연결됨'
    $('status').className='up'
    render(true)
  } catch {
    $('status').textContent='⚠ 연결 끊김 · 재시도 중'
    $('status').className='down'
  } finally { busy=false; schedule() }
}
function render(update=false){
  const open=data.filter(p=>p.isUnlocked)
  $('summary').innerHTML=[['전체 자원',data.length],['연구 완료',open.length],['재고 부족',open.filter(p=>p.danger).length],['즐겨찾기',data.filter(p=>pins.has(p.id)).length]].map(([label,n])=>`<div>${label}<strong>${data.length?n:'—'}</strong></div>`).join('')
  const q=$('query').value.trim().toLowerCase(), k=$('kind').value
  const list=data.filter(p=>(!k||p.kind===k)&&($('locked').checked||p.isUnlocked)&&
    ($('zero').checked||p.quantity!==0)&&(!$('stars').checked||pins.has(p.id))&&p.name.toLowerCase().includes(q))
  function compare(a,b){
    if(sortKey==='name'){
      const result=a.name.localeCompare(b.name,'ko')
      return sortDirection==='desc'?-result:result
    }
    const av=a[sortKey], bv=b[sortKey]
    if(!valid(av)&&!valid(bv)) return 0
    if(!valid(av)) return 1
    if(!valid(bv)) return -1
    const result=av-bv
    return sortDirection==='desc'?-result:result
  }
  const scroller=document.querySelector('.scroll'), scrollTop=scroller.scrollTop, scrollLeft=scroller.scrollLeft
  list.sort((a,b)=>pins.has(b.id)-pins.has(a.id)||compare(a,b)||a.name.localeCompare(b.name,'ko'))
  $('count').textContent='자원 목록 · '+list.length
  $('empty').textContent=list.length?'':data.length?'조건에 맞는 자원이 없습니다.':'게임 API 연결을 기다리고 있습니다.'
  const current=list.find(p=>p.id===selected)||list[0]
  const changed=selected!==current?.id
  selected=current?.id
  const focus=document.activeElement
  const focusId=focus.closest('tr')?.dataset.id
  $('rows').innerHTML=list.map(p=>{
    const pinned=pins.has(p.id)
    const bar=valid(p.ratio)?`<div class="storage-meter"><div class="meter"><i style="width:${Math.min(100,Math.max(0,p.ratio))}%"></i></div><span class="storage-rate">${num(p.ratio)}%</span></div>`:''
    const eta=valid(p.eta)?(p.danger?'⚠ 부족 ':'')+(p.quantity===0?'소진':p.eta<0.01?'0.01개월 미만':num(p.eta)+'개월'):valid(p.net)&&valid(p.quantity)?'유지':'—'
    return `<tr data-id="${esc(p.id)}" class="${selected===p.id?'active':''}">
    <td><button class="pin" aria-label="${esc(p.name)} 고정" aria-pressed="${pinned}">${pinned?'★':'☆'}</button></td>
    <td><button class="name">${icon(p)}${esc(p.name)}${p.isUnlocked?'':' · 미연구'}</button></td>
    <td><strong>${num(p.quantity)}</strong></td><td><div class="storage-values"><span>${num(p.stored)}</span><span> / </span><span>${num(p.cap)}</span></div>${bar}</td>
    <td>${num(p.prod)}</td><td>${num(p.use)}</td><td class="${p.net<0?'down':p.net>0?'up':''}">${p.net>0?'+':''}${num(p.net)}</td>
    <td class="${p.danger?'down':''}">${eta}</td></tr>`
  }).join('')
  scroller.scrollTop=scrollTop; scroller.scrollLeft=scrollLeft
  document.querySelectorAll('th .sort').forEach(button=>{
    const active=button.dataset.sort===sortKey
    button.classList.toggle('active',active)
    button.querySelector('.sort-indicator').textContent=active?(sortDirection==='desc'?' ▼':' ▲'):''
    button.setAttribute('aria-sort',active?(sortDirection==='desc'?'descending':'ascending'):'none')
  })
  if(focusId) [...$('rows').rows].find(row=>row.dataset.id===focusId)?.querySelector('.'+focus.className)?.focus({preventScroll:true})
  if(changed) { revision++; $('detail').textContent=current?'상세 정보 조회 중':'자원을 선택해 주세요.' }
  if(current&&(changed||update)) details(current)
}
document.querySelector('table thead').onclick=e=>{
  const button=e.target.closest('.sort')
  if(!button) return
  sortDirection=sortKey===button.dataset.sort?(sortDirection==='desc'?'asc':'desc'):'desc'
  sortKey=button.dataset.sort
  saveSort(); save(); render()
}
$('rows').onclick=e=>{
  const id=e.target.closest('tr')?.dataset.id
  if(!id) return
  if(e.target.closest('.pin')){
    if(!pins.delete(id)) pins.add(id)
    save()
    render()
  } else {
    selected=id
    $('detail').textContent='상세 정보 조회 중'
    render(true)
    if(innerWidth<=1100) $('detail').scrollIntoView({block:'nearest'})
  }
}

// 완료된 12개월과 진행 중인 마지막 달을 같은 축에 표시합니다.
function chart(h,start){
  if(!h||!start) return '—'
  const [year,month]=start.split('-').map(Number)
  const max=Math.max(1,...[...h.produced,...h.consumed].filter(valid))
  return '<div class="chart">'+h.produced.map((v,i)=>{
    const m=month-1+i, label=(year+Math.floor(m/12))+'년 '+(m%12+1)+'월'
    const bar=n=>valid(n)?`<i style="height:${100*n/max}%"></i>`:'<i>–</i>'
    const info=label+' 생산 '+num(v)+' 소비 '+num(h.consumed[i])
    return `<div tabindex="0" title="${info}" aria-label="${info}">${bar(v)}${bar(h.consumed[i])}<small>${m%12+1}</small></div>`
  }).join('')+'</div>'
}
// API가 설비와 레시피를 ID로 제공하므로 원본 식별자를 그대로 표시합니다.
function sources(label,side){
  return `<h3>${label}<b>${num(side?.total)}</b></h3>`+(side?.rows?.map(r=>
    `<div class="source"><span>${esc(r.machine??r.entity??r.type)}${r.recipe?'<small>'+esc(r.recipe)+'</small>':''}</span><strong>${num(r.quantity)}</strong></div>`
  ).join('')||(side?.total===0?'내역 없음':'—'))
}
// 선택을 빠르게 바꿀 때 늦게 도착한 응답이 다른 자원 정보를 덮지 않도록 합니다.
async function details(p){
  const token=++revision, id=encodeURIComponent(p.id)
  try{
    const [h,s]=await Promise.all([get('products/history?resolution=month&count=12&ids='+id),get('products/sources?period=lastMonth&ids='+id)])
    if(token!==revision) return
    const side=s.products[p.id]
    $('detail').innerHTML=`<div class="title">${icon(p)}<strong>${esc(p.name)}</strong><small>${kinds[p.kind]??'—'}</small></div>
    <h3>월별 추이 <small>마지막 달 진행 중</small></h3>
    <b>▮ 생산</b>　<span class="blue">▮ 소비</span>
    ${chart(h.products[p.id],h.start)}
    <small>지난달 상세 · 설비 및 레시피 ID</small>
    ${sources('생산처',side?.produced)}${sources('소비처',side?.consumed)}`
  }catch{
    if(token===revision && !$('detail').querySelector('.down')) $('detail').insertAdjacentHTML('afterbegin','<p class="down">상세 갱신 실패 · 재시도 중</p>')
  }
}
render()
refresh()
