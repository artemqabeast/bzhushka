'use strict'
const $=id=>document.getElementById(id)
const paths={
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  gear:'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  back:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',x:'M6 6l12 12M18 6 6 18',
  plus:'M12 4v16M4 12h16',pen:'M3 21l1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20Z M15 5l4 4',
  minus:'M4 12h16',drop:'M12 3q6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0Q5.5 10 12 3Z',
  camera:'M5 7h1.5l2-3h7l2 3H20q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2Z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  album:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4M4 18l5-5 3 3 5-6 4 5M10.5 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  flame:'M12 1C13 6 6 7 6 13L4 10Q0 21 12 23C9 21 9 18 13 14Q17 19 14 23C23 21 23 10 17 7L16 11Q16 5 12 1Z',
  dish:'M2 12h20q-1 9-10 9T2 12M8 22h8M7 9q3-2 1-4m4 3q3-2 1-5m4 6q3-2 1-4',
  spark:'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 2v6M16 5h6'
}
function icon(name){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(name==='flame'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(name==='flame'?0:1.85)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
}
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
const weekdays=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
const dateOf=d=>new Date(d+'T12:00:00')
const pad=n=>String(n).padStart(2,'0')
const iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
function shift(day,count){
  const d=dateOf(day)
  d.setDate(d.getDate()+count)
  return iso(d)
}
const dayName=d=>dateOf(d).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})
const fmt=n=>n.toLocaleString('ru-RU')
const error=(form,text)=>$(form).querySelector('.error').textContent=text
let state, month, timer, refresh=0
function toast(text){
  clearTimeout(timer)
  $('toast').textContent=text
  $('toast').hidden=false
  timer=setTimeout(()=>$('toast').hidden=true,3600)
}
async function api(path,data,signal){
  const response=await fetch('/api/'+path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:{},body:JSON.stringify(data),signal})
    .catch(()=>{throw new Error('Нет связи с ПК. Проверьте Tailscale или домашний Wi-Fi и запустите БЖУшку на компьютере.')})
  const result=await response.json()
  if(!response.ok) throw Object.assign(new Error(result.error),{status:response.status})
  return result
}
function screen(id){
  for(const name of ['diary','loading','pair']) $(name).hidden=name!==id
  $('tools').hidden=id!=='diary'
}
async function load(day){
  const n=++refresh
  try{
    const result=await api(day?'diary?day='+day:'diary')
    if(n!==refresh)return
    if(state?.day!==result.day)$('scrollArea').scrollTop=0
    state=result
    screen('diary')
    render()
  }catch(e){
    if(n!==refresh)return
    if(e.status===401)screen('pair')
    else{
      $('loading').querySelector('p').textContent=e.message
      $('retry').hidden=false
      screen('loading')
    }
  }
}
$('retry').onclick=()=>load()
async function pair(pin){
  try{
    error('login','')
    await api('pair',{pin})
    $('pin').value=''
    await load()
  }catch(e){
    await load()
    if(!$('pair').hidden)error('login',e.message)
  }
}
$('login').onsubmit=e=>{e.preventDefault();pair($('pin').value)}
function dayButton(day,short){
  const d=dateOf(day),item=state.days.find(x=>x.day===day)
  const btn=document.createElement('button')
  const status=item?.goal?(item.total<=item.goal?'good':'over'):''
  const label=status==='good'?'в пределах цели':status==='over'?'выше цели':''
  btn.disabled=day>state.today || day<'2000-01-01'
  btn.setAttribute('aria-pressed',String(day===state.day))
  btn.setAttribute('aria-label',dayName(day)+(item?', '+item.total+' ккал '+label:''))
  btn.onclick=()=>{ $('calDialog').close();load(day) }
  if(short){
    btn.innerHTML='<small>'+weekdays[(d.getDay()+6)%7]+'</small>'+d.getDate()+(item?'<i class="mark '+status+'"></i>':'')
  }else{
    btn.className=status
    btn.innerHTML=d.getDate()+'<small>'+(item?(status==='over'?'↑':status==='good'?'✓':'')+item.total:'&nbsp;')+'</small>'
  }
  return btn
}
function calendar(delta=0){
  const d=dateOf(month)
  d.setMonth(d.getMonth()+delta)
  month=iso(d)
  $('month').textContent=d.toLocaleDateString('ru-RU',{month:'long',year:'numeric'}).replace(/ г\.$/,'')
  $('nextMonth').disabled=month.slice(0,7)===state.today.slice(0,7)
  $('prevMonth').disabled=month==='2000-01-01'
  const grid=$('calendar')
  grid.replaceChildren()
  for(const title of weekdays)grid.append(Object.assign(document.createElement('span'),{textContent:title}))
  for(let i=0;i<(d.getDay()+6)%7;i++)grid.append(document.createElement('i'))
  const activeMonth=d.getMonth()
  while(d.getMonth()===activeMonth){
    grid.append(dayButton(iso(d),false))
    d.setDate(d.getDate()+1)
  }
}
$('history').onclick=$('date').onclick=()=>{
  month=state.day.slice(0,8)+'01'
  calendar()
  $('calDialog').showModal()
}
$('prevMonth').onclick=()=>calendar(-1)
$('nextMonth').onclick=()=>calendar(1)
$('today').onclick=()=>{$('calDialog').close();load()}
$('prev').onclick=()=>load(shift(state.day,-1))
$('next').onclick=()=>load(shift(state.day,1))

const nutrients={protein:'Белки',fat:'Жиры',carbs:'Углеводы'}
const keys=Object.keys(nutrients)
const rounded=n=>Math.round(n*10+1e-8)/10
const hasMacros=meal=>keys.every(key=>Number.isFinite(meal[key]))
function renderMacros(id,values,goals){
  $(id).replaceChildren(...keys.map(key=>{
    const cell=document.createElement('div')
    const label=document.createElement('span')
    const amount=document.createElement('b')
    label.textContent=nutrients[key]
    amount.textContent=values ? fmt(rounded(values[key]))+' г' : '–'
    cell.append(label,amount)
    if(goals)cell.append(Object.assign(document.createElement('small'),{textContent:'из '+fmt(rounded(goals[key]))+' г'}))
    return cell
  }))
}
renderMacros('pendingMacros',null)
function renderDayMacros(meals,goals){
  const known=meals.filter(hasMacros)
  const sums={protein:0,fat:0,carbs:0}
  for(const meal of known)for(const k of keys)sums[k]+=meal[k]
  renderMacros('dayMacros',known.length||!meals.length?sums:null,goals)
  $('coverage').textContent=known.length===meals.length?'':known.length?
    'БЖУ учтены для '+known.length+' из '+meals.length+' записей':'В записях за этот день нет данных о БЖУ'
}
function renderWater(){
  const {ml,goal}=state.water
  $('waterSum').textContent=fmt(ml)+' мл'
  $('waterGoal').textContent='из '+fmt(goal)+' мл'
  $('waterFill').style.width=Math.min(ml/goal,1)*100+'%'
  $('waterMinus').disabled=!ml
}
async function drink(change){
  const {day,water}=state
  water.ml=Math.max(0,water.ml+change)
  renderWater()
  try{await api('water',{day,change})}
  catch(e){
    toast(e.message)
    water.ml=Math.max(0,water.ml-change)
    renderWater()
  }
}
$('waterPlus').onclick=()=>drink(250)
$('waterMinus').onclick=()=>drink(-250)
function render(){
  const {day,today,goal,meals}=state
  const prefix=day===today?'Сегодня, ':day===shift(today,-1)?'Вчера, ':''
  $('date').textContent=prefix+dayName(day)+(day.slice(0,4)!==today.slice(0,4)?' '+day.slice(0,4):'')
  $('prev').disabled=day==='2000-01-01'
  $('next').disabled=day>=today
  const monday=shift(day,-((dateOf(day).getDay()+6)%7))
  $('week').replaceChildren(...weekdays.map((_,i)=>dayButton(shift(monday,i),true)))
  const sum=meals.reduce((n,m)=>n+m.kcal,0)
  const value=goal?Math.abs(goal-sum):sum
  const percent=goal?Math.min(sum/goal,1):0
  const excess=!!goal && sum>goal
  $('arc').style.display=percent?'':'none'
  $('arc').setAttribute('stroke-dasharray',(percent*100)+' 100')
  document.querySelector('.progress').classList.toggle('excess',excess)
  $('ticks').innerHTML=Array.from({length:60},(_,i)=>'<path class="'+(i%5?'':'major ')+(i<60*percent?'active':'')+'" transform="rotate('+i*6+' 130 130)" d="M130 3v'+(i%5?5:9)+'"/>').join('')
  $('left').textContent=fmt(value)
  $('left').classList.toggle('long',value>=10000)
  $('caption').textContent=!goal?'ккал съедено':excess?'ккал сверх цели':sum===goal?'Цель достигнута':'ккал осталось'
  $('set').hidden=!!goal
  $('sum').textContent=fmt(sum)
  $('eaten').hidden=!goal
  $('target').textContent=goal?'из '+fmt(goal)+' ккал':''
  renderWater()
  renderDayMacros(meals,state.goalMacros)
  const list=$('list')
  list.replaceChildren()
  if(!meals.length)list.innerHTML='<div class="empty">'+icon('dish')+'За этот день пока нет записей</div>'
  for(const meal of meals){
    const b=document.createElement('button')
    b.className='meal'
    b.innerHTML=(meal.photo?'<img alt="">':'<span class="missing">'+icon('dish')+'</span>')+'<b></b><span>'+fmt(meal.kcal)+'<small>ккал</small></span>'
    if(meal.photo)b.querySelector('img').src=meal.photo
    const name=b.querySelector('b')
    name.textContent=meal.name
    name.append(Object.assign(document.createElement('small'),{textContent:meal.time}))
    b.onclick=()=>openMeal(meal)
    const del=document.createElement('button')
    del.className='swipe-delete'
    del.textContent='Удалить'
    del.setAttribute('aria-label','Удалить: '+meal.name+', '+meal.time)
    del.onclick=async()=>{
      del.disabled=true
      try{
        await api('delete',{id:meal.id})
        await load(state.day)
        toast('Запись удалена')
      }catch(e){del.disabled=false;toast(e.message)}
    }
    const row=document.createElement('div')
    row.className='swipe'
    row.append(b,del)
    list.append(row)
  }
}

document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close())
const profileKeys=['age','height','weight','sex','aim','activity']
const goalInputs={protein:'goalProtein',fat:'goalFat',carbs:'goalCarbs'}
const inputText=n=>String(n??'').replace('.',',')
let calcRequest
function fillGoal(kcal,macros){
  $('goal').value=kcal||''
  for(const key of keys)$(goalInputs[key]).value=inputText(macros?.[key])
}
function openSettings(){
  for(const key of profileKeys)$(key).value=inputText(state.profile?.[key])
  fillGoal(state.currentGoal,state.currentMacros)
  $('goalWater').value=state.currentWater??''
  $('goalWater').placeholder=state.waterAuto+(state.profile?' – по весу':' – обычная норма')
  const {on,from,to,pause}=state.reminder
  $('remind').checked=on
  $('remindOptions').hidden=!on
  $('remindFrom').value=from
  $('remindTo').value=to
  $('remindPause').value=pause
  $('goalHelp').textContent=state.currentGoal?'Новая норма действует с сегодняшнего дня. Прошлые дни сохранят свои значения.':'Рассчитайте норму или введите свою.'
  error('goalForm','')
  calculating(false)
  $('goalDialog').showModal()
  $('goalDialog').scrollTop=0
}
$('settings').onclick=$('set').onclick=openSettings
function readProfile(){
  if(profileKeys.every(key=>!$(key).value.trim()))return null
  if(profileKeys.some(key=>!$(key).value.trim()))throw new Error('Заполните все данные о себе: возраст, рост, вес, пол, цель и активность.')
  return {sex:$('sex').value,aim:$('aim').value,activity:$('activity').value,age:decimal('age'),height:decimal('height'),weight:decimal('weight')}
}
// iPhone shows the permission question only right after a tap and only in the Home Screen app over https.
$('remind').onchange=async()=>{
  const on=$('remind').checked
  $('remindOptions').hidden=!on
  error('goalForm','')
  if(!on)return
  try{
    if(!('PushManager' in window && 'serviceWorker' in navigator))
      throw new Error('Уведомления работают, если открыть БЖУшку с иконки на экране «Домой» по адресу https.')
    if(await Notification.requestPermission()!=='granted')
      throw new Error('Разрешите уведомления для БЖУшки в настройках iPhone и попробуйте ещё раз.')
    await navigator.serviceWorker.register('/sw.js') // rejects instead of waiting forever
    const {pushManager}=await navigator.serviceWorker.ready
    const {endpoint}=await pushManager.subscribe({userVisibleOnly:true,applicationServerKey:state.pushKey})
    await api('phone',{endpoint})
  }catch(e){
    $('remind').checked=false
    $('remindOptions').hidden=true
    error('goalForm',e instanceof DOMException || e instanceof TypeError?'Не удалось включить уведомления. Попробуйте ещё раз.':e.message)
  }
}
$('remindTest').onclick=async()=>{
  error('goalForm','')
  try{await api('remind',{});$('goalHelp').textContent='Отправлено. Уведомление придёт через несколько секунд.'}
  catch(e){error('goalForm',e.message)}
}
function askDrink(){
  if(!state || document.querySelector('dialog[open]'))return
  $('drinkSum').textContent=fmt(state.water.ml)+' из '+fmt(state.water.goal)+' мл'
  $('drinkDialog').showModal()
}
$('drinkYes').onclick=()=>{$('drinkDialog').close();drink(250)}
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('/sw.js').catch(()=>{})
  navigator.serviceWorker.onmessage=()=>load().then(askDrink)
}
function calculating(on){
  $('calc').innerHTML=icon(on?'x':'spark')+(on?'Остановить расчёт':'Рассчитать норму')
  $('goalSave').disabled=on
}
$('calc').onclick=async()=>{
  if(calcRequest)return calcRequest.abort()
  error('goalForm','')
  const controller=new AbortController()
  try{
    const profile=readProfile()
    if(!profile)throw new Error('Сначала заполните данные о себе.')
    calcRequest=controller
    calculating(true)
    $('goalHelp').textContent='Claude считает норму…'
    const result=await api('norm',profile,controller.signal)
    fillGoal(result.kcal,result)
    $('goalHelp').textContent=result.comment+' Расчёт примерный и подходит здоровым взрослым. При болезнях, беременности и кормлении спросите врача.'
  }catch(e){
    $('goalHelp').textContent=''
    if(!controller.signal.aborted)error('goalForm',e.message)
  }finally{calcRequest=null;calculating(false)}
}
$('goalDialog').onclose=()=>calcRequest?.abort()
$('goalForm').onsubmit=async e=>{
  e.preventDefault()
  if(calcRequest)return
  try{
    const data={goal:Number($('goal').value),profile:readProfile()}
    const filled=keys.filter(key=>$(goalInputs[key]).value.trim())
    if(filled.length && filled.length<3)throw new Error('Укажите все три значения БЖУ или оставьте их пустыми.')
    for(const key of filled){
      data[key]=decimal(goalInputs[key])
      if(Number.isNaN(data[key]))throw new Error('Проверьте белки, жиры и углеводы.')
    }
    if($('goalWater').value.trim())data.water=decimal('goalWater')||0
    await api('goal',data)
    await api('reminder',{on:$('remind').checked,from:$('remindFrom').value,to:$('remindTo').value,pause:Number($('remindPause').value)})
    $('goalDialog').close()
    await load(state.day)
    toast('Настройки сохранены')
  }catch(e){error('goalForm',e.message)}
}
let selected, request
function decimal(id){
  const text=$(id).value.trim().replace(',','.')
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)?Number(text):NaN
}
let macroBase
function readMacros(){
  if(keys.every(k=>!$(k).value.trim()))return {}
  const values=Object.fromEntries(keys.map(k=>[k,decimal(k)]))
  return keys.every(k=>values[k]>=0 && values[k]<=50000)?values:null
}
function rememberMacros(){
  macroBase={values:readMacros(),quantity:decimal('quantity'),unit:$('unit').value}
}
function scaleMacros(){
  if(!macroBase?.values || !hasMacros(macroBase.values))return
  const q=decimal('quantity')
  if(!(q>0 && macroBase.quantity>0) || $('unit').value!==macroBase.unit)return
  for(const key of keys)$(key).value=String(rounded(macroBase.values[key]*q/macroBase.quantity)).replace('.',',')
}
for(const key of keys)$(key).oninput=rememberMacros
function updatePortion(){
  const unit=$('unit').value
  const active=!!($('quantity').value || $('density').value)
  $('basis').textContent=unit==='шт'?'Ккал за 1 шт':'Ккал на 100 '+unit
  $('kcal').readOnly=active
  $('direct').hidden=!active
  $('portionStatus').textContent=''
  error('mealForm','')
  if(!active)return {}
  const quantity=decimal('quantity'), density=decimal('density')
  const kcal=Math.round(quantity*density/(unit==='шт'?1:100)+1e-8)
  const valid=quantity>0 && quantity<=50000 && density>=0 && density<=50000 && kcal<=50000
  $('kcal').value=valid?String(kcal):''
  $('portionStatus').textContent=valid?kcal+' ккал':'Заполните оба поля'
  return valid?{quantity,unit,density}:null
}
function showPortion(item){
  $('quantity').value=String(item.quantity??'').replace('.',',')
  $('unit').value=item.unit||'г'
  $('density').value=String(item.density??'').replace('.',',')
  for(const key of keys)$(key).value=String(item[key]??'').replace('.',',')
  $('macroEditor').open=hasMacros(item)
  rememberMacros()
  updatePortion()
}
// Older single-item estimates stored the original portion only in the breakdown.
function legacyPortion(item){
  if(item.quantity || !item.details)return item
  const parts=[...item.details.matchAll(/≈ (\d+) (г|мл) · (\d+) ккал/g)]
  if(parts.length!==1 || Number(parts[0][3])!==item.kcal)return item
  const quantity=Number(parts[0][1])
  if(!quantity)return item
  const unit=/кола|колу|cola|колы|лимонад|спрайт|фанта|пепси|pepsi|sprite|fanta/i.test(item.name)?'мл':parts[0][2]
  return {quantity,unit,density:Number((100*item.kcal/quantity).toFixed(5))}
}
$('quantity').oninput=()=>{updatePortion();scaleMacros()}
$('quantity').onchange=()=>{if(!(macroBase.quantity>0))rememberMacros()}
$('density').oninput=updatePortion
$('unit').onchange=()=>{updatePortion();rememberMacros()}
$('direct').onclick=()=>{
  $('quantity').value=$('density').value=''
  rememberMacros()
  updatePortion()
  $('kcal').focus()
  $('kcal').select()
}
function quickView(active){
  $('quick').hidden=!active
  $('editFields').hidden=active
  $('editor').classList.toggle('compact',active)
  if(active){
    $('dishName').textContent=$('name').value
    $('dishTotal').textContent='≈ '+fmt(Number($('kcal').value))+' ккал'
    const values=readMacros()
    renderMacros('dishMacros',values && hasMacros(values)?values:null)
    $('analysis').textContent=''
  }
}
$('adjust').onclick=()=>quickView(false)
function openMeal(meal={}){
  request?.abort()
  request=null
  const now=new Date()
  selected=meal
  error('mealForm','')
  $('editorTitle').textContent=meal.id?'Изменить запись':'Приём пищи'
  $('remove').hidden=!meal.id
  $('extra').hidden=$('withPhoto').hidden=!meal.photo
  $('more').open=false
  if(meal.photo)$('preview').src=meal.photo
  else $('preview').removeAttribute('src')
  for(const key of ['name','note','kcal'])$(key).value=meal[key]??''
  const original=legacyPortion(meal)
  showPortion({...meal,...original})
  $('day').max=state.today
  $('day').value=meal.day||state.day
  $('time').value=meal.time||pad(now.getHours())+':'+pad(now.getMinutes())
  $('details').textContent=meal.details||''
  $('analysis').textContent=original!==meal?'По прежней оценке. Сверьте количество и калорийность с упаковкой.':''
  quickView(false)
  estimating(false)
  $('editor').showModal()
  $('editor').scrollTop=0
  if(meal.photo&&!meal.id)estimate()
}
$('editor').onclose=()=>{
  if($('editor').open)return
  request?.abort()
  request=null
}
function estimating(loading){
  $('editFields').hidden=loading || !$('quick').hidden
  $('cancelEstimate').hidden=!loading
  $('pendingMacros').hidden=!loading
  $('save').hidden=loading
  $('editor').classList.toggle('pending',loading)
  $('estimate').innerHTML=icon(loading?'x':'spark')+(loading?'Остановить оценку':'Пересчитать по фото')
  for(const key of ['name','quantity','unit','density','direct','kcal','save','remove'])$(key).disabled=loading
}
async function estimate(){
  if(request){
    request.abort()
    request=null
    estimating(false)
    $('analysis').textContent='Можно ввести данные вручную или повторить оценку.'
    return
  }
  const controller=new AbortController()
  request=controller
  estimating(true)
  $('more').open=true
  $('analysis').textContent='Оцениваю калории и БЖУ по фото… Обычно это занимает меньше минуты.'
  const note=$('note').value
  try{
    const result=await api('analyze',{photo:selected.photo,note},controller.signal)
    if(controller.signal.aborted)return
    $('name').value=result.name
    $('kcal').value=result.kcal
    showPortion(result)
    $('details').textContent=result.details
    $('more').open=note!==$('note').value
    quickView(true)
    $('editor').scrollTop=0
  }catch(e){
    if(!controller.signal.aborted)$('analysis').textContent=e.message+' Можно заполнить поля вручную.'
  }finally{
    if(request===controller){request=null;estimating(false)}
  }
}
$('cancelEstimate').onclick=$('estimate').onclick=estimate
$('note').oninput=()=>{
  if(!request)$('analysis').textContent='Нажмите «Пересчитать по фото», чтобы учесть уточнение.'
}
$('manual').onclick=()=>openMeal()
$('shoot').onclick=()=>$('cam').click()
$('album').onclick=()=>$('gallery').click()
async function photoUri(file) {
  const url=URL.createObjectURL(file)
  try{
    const img=new Image()
    img.src=url
    await img.decode()
    const scale=Math.min(1,1152/Math.max(img.naturalWidth,img.naturalHeight))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
    const uri=canvas.toDataURL('image/jpeg',.84)
    if(!uri.startsWith('data:image/jpeg'))throw new Error()
    return uri
  }finally{URL.revokeObjectURL(url)}
}
$('cam').onchange=$('gallery').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try{ openMeal({photo:await photoUri(file)}) }
  catch{toast('Не удалось открыть фото. Попробуйте JPEG или снимок экрана.')}
}
async function commit(path,data,day,message){
  $('save').disabled=$('remove').disabled=true
  try{
    await api(path,data)
    $('editor').close()
    await load(day)
    toast(message)
  }catch(e){error('mealForm',e.message)}
  finally{$('save').disabled=$('remove').disabled=false}
}
$('mealForm').onsubmit=e=>{
  e.preventDefault()
  if(request || $('save').disabled)return
  const portion=updatePortion()
  if(!portion){
    error('mealForm','Укажите количество больше нуля и калорийность от нуля. Для прямого ввода нажмите «Только ккал».')
    return
  }
  const macros=readMacros()
  if(!macros){
    quickView(false)
    $('macroEditor').open=true
    error('mealForm','Укажите все три значения БЖУ в граммах или оставьте их пустыми.')
    return
  }
  const data={...portion,...macros,id:selected.id,photo:selected.photo||'',details:$('details').textContent,kcal:Number($('kcal').value)}
  for(const key of ['day','time','note','name'])data[key]=$(key).value
  commit('meal',data,data.day,'Запись сохранена')
}
$('remove').onclick=()=>{
  if(selected.id && confirm('Удалить эту запись из дневника?'))commit('delete',{id:selected.id},state.day,'Запись удалена')
}
const initialPin=location.hash.slice(1)
const fromReminder=location.search==='?water'
if(initialPin || fromReminder)history.replaceState(null,'','/')
if(/^\d{6}$/.test(initialPin))pair(initialPin)
else load().then(()=>{if(fromReminder)askDrink()})

function wake(){
  if(!state || $('diary').hidden || document.querySelector('dialog[open]') || document.hidden)return
  load(state.day===state.today?undefined:state.day)
}
document.addEventListener('visibilitychange',wake)
window.addEventListener('pageshow',e=>{if(e.persisted)wake()})
setInterval(()=>{
  if(state && state.today!==iso(new Date()))wake()
},30000)

