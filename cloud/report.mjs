// Produce an offline report over SSH. There is no public report route.
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {accepts} from './schema.mjs'

const db=new DatabaseSync(join(process.env.F07_DATA||'/var/lib/foundry07','events.sqlite'),{readOnly:true})
const hours=Number(process.argv.find(s=>s.startsWith('--hours='))?.slice(8)||168)
if(!Number.isInteger(hours)||hours<1||hours>168)throw Error('Choose 1 to 168 hours')
const since=(Math.floor(Date.now()/3600000)-hours)*3600000
const rows=db.prepare('SELECT at,build,body FROM events WHERE at>? ORDER BY at DESC').all(since)
 .flatMap(({at,build,body})=>{const row=JSON.parse(body);return accepts(row)?[{...row,at,build}]:[]})
db.close()
const uniq=(arr,key)=>[...new Set(arr.map(r=>r[key]))]
const perf=rows.filter(r=>r.kind==='perf')
function group(list,fn){
 const groups=new Map()
 for(const row of list){
  const id=fn(row)
  if(!groups.has(id))groups.set(id,[])
  groups.get(id).push(row)
 }
 return [...groups.entries()].sort((a,b)=>b[1].length-a[1].length)
}
const sum=(rows,key)=>rows.reduce((s,v)=>s+v[key],0)
function quantile(list,key,q){
 const values=list.map(r=>r[key]).sort((a,b)=>a-b)
 return values.length?values[Math.ceil(q*values.length)-1]:'—'
}
function metrics(list){
 return [list.length,list.length?+(1000*sum(list,'frames')/sum(list,'ms')).toFixed(1):'—',quantile(list,'low',.5),
  quantile(list,'p95',.5),sum(list,'stalls'),quantile(list.filter(r=>r.rtt),'rtt',.5),quantile(list.filter(r=>r.gpuMs),'gpuMs',.5)]
}
const label=r=>[r.gpu,r.model,r.os,r.browser,r.backend,r.quality,r.screen,r.phase,r.map||(r.build==='y07-d681adac56fb'?'foundry':'—'),r.path||"—",r.build].join(' · ')
const cards=[['对局采样段',perf.length],['加权帧率',metrics(perf)[1]],['错误记录',rows.filter(r=>r.kind==='fault').length],['主动反馈',rows.filter(r=>r.kind==='player').length]]
const device=group(perf,label).map(([name,list])=>[name,...metrics(list)])
const faults=group(rows.filter(r=>r.kind!=='perf'),r=>[r.kind,r.code,r.source,r.line,label(r)].join('/'))
 .map(([,list])=>{const r=list[0];return [r.kind==='player'?'玩家':'自动',r.code,r.source?r.source+' #'+r.line:'—',label(r),list.length,new Date(r.at).toISOString().slice(0,13).replace('T',' ')+'h']})
const detail=perf.slice(0,200).map(r=>[new Date(r.at).toISOString().slice(5,13).replace('T',' ')+'h',label(r),r.cores||'—',r.ram||'—',r.scale+'%'+(r.auto?' 自动':''),r.calls,r.fps,r.low,r.p95,r.stalls,r.rtt||'—',r.rtt95||'—',r.loopMax||'—',r.slowSeconds??'—'])
const sections=[
 ['按配置汇总',['显卡 / 机型 / 系统 / 浏览器 / 后端 / 画质 / 窗口 / 场景 / 地图 / 渲染 / 构建','段数','FPS','1% Low','帧时 P95 ms','慢帧','延迟 ms','GPU ms'],device],
 ['故障和玩家反馈',['来源','类别','模块与行号','配置','次数','最近 UTC'],faults],
 ['最近 200 段',['UTC','配置','线程档','内存档 GB','比例','绘制次数','FPS','1% Low','帧时 P95 ms','慢帧','延迟 ms','延迟 P95 ms','服务循环最长间隔 ms','慢帧累计秒'],detail]
]
const summary={hours,cards,sections}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
if(process.argv.includes('--html')){
 const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>熔铸 07 · 对局诊断</title><style>'+
 'body{background:#0b141b;color:#d7e6ef;margin:4vh 4vw 6rem;font:15px/1.6 system-ui}header{color:#eca64f;font-weight:700;letter-spacing:.12em}h1{font-size:34px;line-height:1.2;margin:.6em 0}h2{font-size:19px;margin:2rem 0 .7rem}section{display:flex;gap:1rem;flex-wrap:wrap}article{border-top:2px solid #ffbb60;padding:1.2rem;background:#162530;flex:1;min-width:130px}b{display:block;font-size:32px;color:white}p,small{color:#a9beca}div{overflow:auto;max-height:58vh}table{width:100%;border-collapse:collapse;text-align:left;font-variant-numeric:tabular-nums}td,th{padding:.68rem .85rem;border-bottom:1px solid #273741}th{background:#1a2b35;color:#ffbc69;white-space:nowrap;position:sticky;top:0}tr:hover{background:#192832}td{min-width:3rem}td:first-child{min-width:9rem}</style>'+
 '<header>FOUNDRY 07　 /　 ONLINE</header><h1>对局诊断</h1><p>最近 '+hours+' 小时　·　生成于 '+new Date().toISOString().slice(0,16).replace('T',' ')+' UTC</p><section>'+
 cards.map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join('')+'</section>'+
 '<p>仅含自愿上报的采样段，段数不代表人数。慢帧超过 50 ms。帧率按有效时间加权。其余汇总指标取各段的中位数，未提供的值显示为 —。</p>'+
 sections.map(([name,heads,data])=>'<h2>'+name+'</h2><div><table><thead><tr>'+heads.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+
 (data.length?data.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+heads.length+'">暂无记录</td></tr>')+'</tbody></table></div>').join('')+'</html>'
 process.stdout.write(html)
}else console.log(JSON.stringify(summary))
