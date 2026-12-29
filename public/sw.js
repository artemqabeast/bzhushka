const show=async()=>{
  let body='Отметьте, когда выпьете 250 мл'
  try{
    const response=await fetch('/api/water',{signal:AbortSignal.timeout(4000)})
    const {ml,goal}=await response.json()
    if(response.ok)body='Сегодня '+ml.toLocaleString('ru-RU')+' из '+goal.toLocaleString('ru-RU')+' мл'
  }catch{} // no connection to the PC: the reminder itself still matters
  return self.registration.showNotification('Пора выпить воды',{body,icon:'/icon.png',tag:'water'})
}
self.addEventListener('push',e=>e.waitUntil(show()))
self.addEventListener('notificationclick',e=>{
  e.notification.close()
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(([page])=>{
    if(!page)return clients.openWindow('/?water')
    page.postMessage('water')
    return page.focus()
  }))
})
