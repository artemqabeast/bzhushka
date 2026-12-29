import { generateKeyPairSync, createPrivateKey, sign } from 'node:crypto'

// Only the browsers' own push services, so a saved address cannot point the server elsewhere.
const services=/^https:\/\/([\w-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//
export const isPushService=url=>typeof url==='string' && url.length<=1000 && services.test(url)

export function newKey() {
  return generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey.export({format:'jwk'})
}
export function publicKey({x,y}) {
  return Buffer.concat([Buffer.from([4]),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64url')
}
const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')

// Empty push: nothing personal goes through Apple, the phone asks this PC for the numbers itself.
export async function sendPush(endpoint,key) {
  const token=part({typ:'JWT',alg:'ES256'})+'.'+part({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:'https://example.com'})
  const signature=sign('sha256',Buffer.from(token),{key:createPrivateKey({key,format:'jwk'}),dsaEncoding:'ieee-p1363'}).toString('base64url')
  const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'vapid t='+token+'.'+signature+', k='+publicKey(key),TTL:'3600',Urgency:'high'}})
  return response.status
}

// now: Date, at/last: time of the last drink and of the last reminder in ms.
export function isDue(now,{on,from,to,pause},{ml,goal,at},last) {
  const time=now.toTimeString().slice(0,5)
  return on && time>=from && time<to && ml<goal && now-Math.max(at,last)>=pause*60000
}
