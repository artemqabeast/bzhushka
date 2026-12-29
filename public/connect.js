const $=id=>document.getElementById(id)
async function post(action) {
  const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  if(!r.ok)throw new Error()
}
async function update(){
  try{
    const {phone,svg,pin,until,vpn}=await (await fetch('/api/connect')).json()
    if(!phone){
      $('info').textContent='Домашняя сеть не найдена. Подключите ПК к Wi-Fi или роутеру и перезапустите БЖУшку.'
      return
    }
    if(vpn)$('info').textContent='Включите Tailscale на iPhone и наведите камеру на QR-код. Домашний Wi-Fi не нужен.'
    else if(!svg)$('info').textContent='Подключите iPhone к домашнему Wi-Fi.'
    $('phone').hidden=false
    $('qr').innerHTML=svg
    $('address').textContent=phone
    $('code').textContent=pin
    $('expiry').textContent='Код действует до '+new Date(until).toLocaleTimeString('ru-RU')+' или до первого входа. Для повторного входа обновите код.'
  }catch{
    $('phone').hidden=true
    $('info').textContent='Запустите БЖУшку через Start.cmd и обновите страницу.'
  }
}
$('renew').onclick=async()=>{await post('refresh');await update()}
$('revoke').onclick=async()=>{
  if(!confirm('Отключить все телефоны? Записи останутся на ПК.'))return
  await post('revoke')
  await update()
  $('help').textContent='Все телефоны отключены. Для нового входа используйте код выше.'
}
$('stop').onclick=async()=>{
  if(!confirm('Остановить сервер дневника на этом ПК?'))return
  await post('stop')
  $('connect').textContent='БЖУшка остановлена. Чтобы снова подключиться, откройте Start.cmd.'
}
update()
