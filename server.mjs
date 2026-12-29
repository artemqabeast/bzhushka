import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { randomInt, randomBytes, createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { openDiary, check, picture, field, person, today } from './diary.mjs'
import { analyze, norm } from './vision.mjs'
import { homeNetwork } from './network.mjs'
import { isDue, publicKey, sendPush } from './push.mjs'

const test=process.env.LIME_TEST==='1'
const port=test?Number(process.env.LIME_PORT):8788
const db=openDiary(test?process.env.LIME_DATA:join(import.meta.dirname,'data'))
const local='127.0.0.1'
const lan=!test && homeNetwork(networkInterfaces())
// Tailscale: encrypted private network, reachable over mobile internet. Its address also works at home.
const vpn=!test && networkInterfaces().Tailscale?.find(i=>i.family==='IPv4')
// iPhone allows notifications only over https. Tailscale serves https on this PC's private name and passes
// requests to a separate local port: they must never be mistaken for requests made on the PC itself.
const proxyPort=port+1
function httpsName() {
  try {
    const run=(...args)=>execFileSync(join(process.env.ProgramFiles,'Tailscale/tailscale.exe'),args,{encoding:'utf8',timeout:5000,windowsHide:true,stdio:['ignore','pipe','ignore']})
    const name=JSON.parse(run('status','--json')).CertDomains?.[0]
    if(!name) return
    const target='http://'+local+':'+proxyPort
    const used=JSON.parse(run('serve','status','--json')).Web?.[name+':443']?.Handlers?.['/']
    if(used && used.Proxy!==target) return // the address already serves another program: leave it alone
    run('serve','--bg','--https=443',target)
    return name
  } catch {}
}
const site=test?process.env.LIME_SITE:vpn && httpsName()
const phone=site?'https://'+site:vpn||lan?'http://'+(vpn||lan).address+':'+port:''
const tailnet=/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./
const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/sw.js':'sw.js','/icon.png':'icon.png','/apple-touch-icon.png':'icon.png','/favicon.ico':'icon.png','/manifest.webmanifest':'manifest.webmanifest'}
const types={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',png:'image/png',webmanifest:'application/manifest+json'}
let pin='', until=0, attempts=0, busy=false
// Cookies are shared between ports: the name must differ from the original Lime on 8787.
const hash=value=>createHash('sha256').update(value).digest('hex')

function connection() {
  if(Date.now()>=until) {
    pin=String(randomInt(100000,1000000))
    until=Date.now()+15*60000
    attempts=0
  }
  let svg=''
  if(phone) try {
    const QR=createRequire(import.meta.url)(join(dirname(process.execPath),'node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode'))
    const qr=new QR(-1,0)
    qr.addData(phone+'/#'+pin)
    qr.make()
    const side=qr.modules.length+8
    let path=''
    qr.modules.forEach((row,y)=>row.forEach((on,x)=>{if(on) path+='M'+(x+4)+' '+(y+4)+'h1v1h-1Z'}))
    svg='<svg aria-label="QR-код для iPhone" class="qr" viewBox="0 0 '+side+' '+side+'" shape-rendering="crispEdges"><path d="'+path+'"/></svg>'
  } catch {}
  return {phone,svg,pin,until,vpn:!!vpn}
}

async function readJSON(req) {
  check(req.headers['content-type']?.split(';')[0]==='application/json')
  let length=0
  const parts=[]
  for await (const piece of req) {
    length+=piece.length
    check(length<1900000,'Файл слишком большой.',413)
    parts.push(piece)
  }
  try {
    const body=JSON.parse(Buffer.concat(parts).toString())
    if(body && typeof body==='object' && !Array.isArray(body)) return body
  } catch {}
  check(false)
}

async function handle(req,res) {
  const send=(body,status=200,type='application/json; charset=utf-8')=>{
    res.writeHead(status,{'Content-Type':type})
    res.end(Buffer.isBuffer(body)?body:JSON.stringify(body))
  }
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  try {
    const {remoteAddress,localAddress,localPort}=req.socket
    const secure=!!site && localPort===proxyPort
    const pc=!secure && localAddress===local && remoteAddress===local
    const host=secure?site:localAddress+':'+port
    check((pc || secure || (lan && lan.has(remoteAddress) && localAddress===lan.address)
      || (vpn && tailnet.test(remoteAddress) && localAddress===vpn.address)) && req.headers.host===host,'Нет доступа.',403)
    const origin=(secure?'https://':'http://')+host
    const url=new URL(req.url,origin)
    const path=url.pathname
    const post=req.method==='POST'
    check(url.origin===origin && (!req.headers.origin || req.headers.origin===origin)
      && (post ? req.headers.origin===origin : req.method==='GET'),'Запрос отклонён.',403)
    if(!post && (Object.hasOwn(files,path) || (pc && path==='/connect'))) {
      const file=files[path] || 'connect.html'
      return send(readFileSync(join(import.meta.dirname,'public',file)),200,types[file.split('.').pop()])
    }
    if(!post && path==='/api/health') return send({app:'lime-claude',home:!!phone})
    if(pc && !post && path==='/connect.js') return send(readFileSync(join(import.meta.dirname,'public','connect.js')),200,types.js)
    if(pc && !post && path==='/api/connect') return send(connection())
    if(pc && post && (path==='/api/revoke' || path==='/api/refresh')) {
      await readJSON(req)
      if(path==='/api/revoke') db.revoke()
      until=0
      return send({ok:true})
    }
    if(pc && post && path==='/api/stop') {
      await readJSON(req)
      send({ok:true})
      return setTimeout(()=>process.exit(0),300)
    }
    if(post && path==='/api/pair') {
      const body=await readJSON(req)
      check(Date.now()<until,'Обновите страницу подключения на ПК и введите новый код.',401)
      if(attempts++>=8) { until=0; check(false,'Обновите код на компьютере.',429) }
      check(body.pin===pin,'Код не совпал. Проверьте цифры на ПК.',401)
      until=0
      const value=randomBytes(32).toString('hex')
      db.remember(hash(value))
      res.setHeader('Set-Cookie','limeclaude='+value+'; Max-Age=15552000; HttpOnly; SameSite=Strict; Path=/'+(secure?'; Secure':''))
      return send({ok:true})
    }
    const cookie=req.headers.cookie?.match(/(?:^|;\s*)limeclaude=([a-f0-9]{64})(?:;|$)/)
    check(pc || (cookie && db.authorized(hash(cookie[1]))),'Подключите телефон.',401)
    if(!post && path==='/api/diary') return send({...db.read(url.searchParams.get('day')??today()),pushKey:publicKey(db.pushKey())})
    if(!post && path==='/api/water') return send(db.water(today()))
    check(post,'Страница не найдена.',404)
    const body=await readJSON(req)
    if(path==='/api/goal') db.setGoal(body)
    else if(path==='/api/meal') return send({id:db.save(body)})
    else if(path==='/api/water') return send(db.drink(body))
    else if(path==='/api/reminder') db.setReminder(body)
    else if(path==='/api/phone') db.addPhone(body.endpoint)
    else if(path==='/api/remind') check(await remind(),'Уведомление не отправлено. Проверьте интернет на ПК или выключите и снова включите напоминания.',422)
    else if(path==='/api/delete') db.delete(body.id)
    else if(path==='/api/analyze' || path==='/api/norm') {
      let ask
      if(path==='/api/norm') {
        const profile=person(body)
        ask=signal=>norm(profile,signal)
      } else {
        const photo=picture(body.photo), note=field(body.note??'',240)
        ask=signal=>analyze(photo,note,signal)
      }
      check(!busy,'Claude занят другим запросом. Повторите чуть позже.',429)
      busy=true
      const controller=new AbortController()
      res.once('close',()=>controller.abort())
      try {
        return send(await ask(controller.signal))
      } catch(e) {
        return send({error:e.message || 'Claude не ответил. Повторите попытку.'},422)
      } finally {busy=false}
    } else check(false,'Страница не найдена.',404)
    send({ok:true})
  } catch(e) {
    if(!res.destroyed && !res.headersSent) send({error:e.status?e.message:'Не удалось выполнить запрос. Попробуйте ещё раз.'},e.status || 500)
  }
}
async function remind() {
  let sent=0
  for(const endpoint of db.phones()) {
    const status=await sendPush(endpoint,db.pushKey()).catch(()=>0)
    if(status>=200 && status<300) sent++
    else console.log('Push failed',status)
    if(status===404 || status===410) db.forgetPhone(endpoint) // notifications were turned off on that phone
  }
  if(sent) db.reminded()
  return sent
}
if(!test) setInterval(()=>{
  if(isDue(new Date(),db.reminder(),db.water(today()),db.lastReminder())) remind()
},60000)
if(site) http.createServer({requestTimeout:30000,headersTimeout:15000},handle).listen(proxyPort,local)
for (const address of [local,...[lan,vpn].filter(Boolean).map(i=>i.address)]) {
  const server=http.createServer({requestTimeout:30000,headersTimeout:15000},handle)
  server.listen(port,address,()=>console.log('Diary http://'+address+':'+port))
}
