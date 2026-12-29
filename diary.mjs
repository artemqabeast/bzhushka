import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { isPushService, newKey } from './push.mjs'

export function check(ok, message = 'Проверьте заполненные поля.', status = 400) {
  if (!ok) throw Object.assign(new Error(message), {status})
}
export function today() {
  const d = new Date()
  return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
}
function validateDay(day) {
  const date = new Date(day+'T12:00:00Z')
  check(typeof day === 'string' && /^20\d\d-\d\d-\d\d$/.test(day) && day<=today()
    && Number.isFinite(+date) && date.toISOString().slice(0,10)===day, 'Проверьте дату записи.')
}
export function picture(photo) {
  check(typeof photo==='string' && photo.length<=1800000 &&
    /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(photo), 'Выберите другое фото в формате JPEG.')
  return photo
}
export function field(value,limit) {
  check(typeof value==='string' && value.length<=limit)
  return value.trim()
}
function calories(n,min=1) {
  check(Number.isInteger(n) && n>=min && n<=50000,'Введите целое число от '+min+' до 50 000 ккал.')
  return n
}
function macros(values) {
  check(values.every(n=>n===null) || values.every(n=>Number.isFinite(n) && n>=0 && n<=50000),
    'Проверьте белки, жиры и углеводы. Укажите все три значения или оставьте их пустыми.')
  return values
}
export function person({sex,age,height,weight,activity,aim}) {
  check(['m','f'].includes(sex),'Укажите пол.')
  check(Number.isInteger(age) && age>=14 && age<=100,'Проверьте возраст: от 14 до 100 лет.')
  check(Number.isFinite(height) && height>=120 && height<=230,'Проверьте рост: от 120 до 230 см.')
  check(Number.isFinite(weight) && weight>=30 && weight<=300,'Проверьте вес: от 30 до 300 кг.')
  check(['low','light','medium','high'].includes(activity),'Укажите активность.')
  check(['lose','keep','gain'].includes(aim),'Укажите цель.')
  return {sex,age,height,weight,activity,aim}
}
function id(n) {
  check(Number.isSafeInteger(n) && n>0)
  return n
}

export function openDiary(directory) {
  mkdirSync(directory,{recursive:true})
  const db = new DatabaseSync(join(directory,'lime.sqlite'))
  db.exec(`
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS goals (day TEXT PRIMARY KEY, kcal INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, time TEXT NOT NULL,
      name TEXT NOT NULL, kcal INTEGER NOT NULL, details TEXT NOT NULL,
      note TEXT NOT NULL, photo TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS meal_date ON meals(day,time);
  `)
  if(db.prepare('PRAGMA user_version').get().user_version<2) {
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE meals ADD COLUMN quantity REAL;
      ALTER TABLE meals ADD COLUMN unit TEXT;
      ALTER TABLE meals ADD COLUMN density REAL;
      PRAGMA user_version=2;
      COMMIT;`)
  }
  if(db.prepare('PRAGMA user_version').get().user_version<3) {
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE meals ADD COLUMN protein REAL;
      ALTER TABLE meals ADD COLUMN fat REAL;
      ALTER TABLE meals ADD COLUMN carbs REAL;
      PRAGMA user_version=3;
      COMMIT;`)
  }
  if(db.prepare('PRAGMA user_version').get().user_version<4) {
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE goals ADD COLUMN protein REAL;
      ALTER TABLE goals ADD COLUMN fat REAL;
      ALTER TABLE goals ADD COLUMN carbs REAL;
      CREATE TABLE profile (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
      PRAGMA user_version=4;
      COMMIT;`)
  }
  if(db.prepare('PRAGMA user_version').get().user_version<5) {
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE goals ADD COLUMN water INTEGER;
      CREATE TABLE water (day TEXT PRIMARY KEY, ml INTEGER NOT NULL);
      PRAGMA user_version=5;
      COMMIT;`)
  }
  if(db.prepare('PRAGMA user_version').get().user_version<6) {
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE water ADD COLUMN at INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE phones (endpoint TEXT PRIMARY KEY);
      CREATE TABLE options (name TEXT PRIMARY KEY, data TEXT NOT NULL);
      PRAGMA user_version=6;
      COMMIT;`)
  }
  const option=(name,initial)=>JSON.parse(db.prepare('SELECT data FROM options WHERE name=?').get(name)?.data ?? JSON.stringify(initial))
  const setOption=(name,data)=>db.prepare('INSERT OR REPLACE INTO options VALUES (?,?)').run(name,JSON.stringify(data))
  if(!option('pushKey',null)) setOption('pushKey',newKey())
  const profileOf=()=>JSON.parse(db.prepare('SELECT data FROM profile').get()?.data ?? 'null')
  function waterOf(day) {
    const weight=profileOf()?.weight
    // No own water goal: about 30 ml per kg, or 2 litres while the weight is unknown.
    const auto=weight?Math.round(weight*30/100)*100:2000
    const own=db.prepare('SELECT water FROM goals WHERE day<=? ORDER BY day DESC LIMIT 1').get(day)?.water ?? null
    const {ml,at}=db.prepare('SELECT ml,at FROM water WHERE day=?').get(day) ?? {ml:0,at:0}
    return {ml,at,goal:own ?? auto,own,auto}
  }
  return {
    remember(token) {
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
      db.prepare('INSERT INTO sessions VALUES (?,?)').run(token,Date.now()+180*86400000)
    },
    authorized(token) {
      return !!token && !!db.prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').get(token,Date.now())
    },
    revoke() { db.exec('DELETE FROM sessions; DELETE FROM phones') },
    water:waterOf,
    pushKey:()=>option('pushKey'),
    phones:()=>db.prepare('SELECT endpoint FROM phones').all().map(row=>row.endpoint),
    addPhone(endpoint) {
      check(isPushService(endpoint),'Этот браузер не поддерживает уведомления.')
      db.prepare('INSERT OR IGNORE INTO phones VALUES (?)').run(endpoint)
    },
    forgetPhone(endpoint) { db.prepare('DELETE FROM phones WHERE endpoint=?').run(endpoint) },
    reminder:()=>option('reminder',{on:false,from:'10:00',to:'21:00',pause:120}),
    setReminder({on,from,to,pause}) {
      const time=value=>typeof value==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
      check(typeof on==='boolean' && [60,90,120,180].includes(pause))
      check(time(from) && time(to) && from<to,'Проверьте время напоминаний: начало должно быть раньше конца.')
      setOption('reminder',{on,from,to,pause})
    },
    lastReminder:()=>option('lastReminder',0),
    reminded:()=>setOption('lastReminder',Date.now()),
    read(day) {
      validateDay(day)
      const goals=db.prepare('SELECT * FROM goals ORDER BY day DESC').all()
      const goalRow=d=>goals.find(g=>g.day<=d) || goals.at(-1)
      const goal=d=>goalRow(d)?.kcal ?? null
      const goalMacros=d=>{const g=goalRow(d);return g && g.protein!==null?{protein:g.protein,fat:g.fat,carbs:g.carbs}:null}
      const {ml,goal:waterGoal,auto:waterAuto}=waterOf(day)
      const days=db.prepare('SELECT day,SUM(kcal) AS total FROM meals GROUP BY day ORDER BY day DESC').all()
      for(const item of days) item.goal=goal(item.day)
      const meals=db.prepare('SELECT * FROM meals WHERE day=? ORDER BY time DESC,id DESC').all(day)
      return {day,today:today(),goal:goal(day),currentGoal:goal(today()),goalMacros:goalMacros(day),currentMacros:goalMacros(today()),
        profile:profileOf(),water:{ml,goal:waterGoal},waterAuto,currentWater:waterOf(today()).own,reminder:this.reminder(),days,meals}
    },
    // profile: undefined keeps the saved one, null clears it.
    setGoal({goal,protein=null,fat=null,carbs=null,water=null,profile}) {
      check(water===null || (Number.isInteger(water) && water>=500 && water<=10000),'Проверьте норму воды: от 500 до 10 000 мл.')
      const values=[calories(goal),...macros([protein,fat,carbs]),water]
      if(profile) profile=person(profile)
      if (!db.prepare('SELECT 1 FROM goals LIMIT 1').get())
        db.prepare('INSERT INTO goals VALUES (?,?,?,?,?,?)').run('2000-01-01',...values)
      db.prepare('INSERT OR REPLACE INTO goals VALUES (?,?,?,?,?,?)').run(today(),...values)
      if(profile) db.prepare('INSERT OR REPLACE INTO profile VALUES (1,?)').run(JSON.stringify(profile))
      else if(profile===null) db.exec('DELETE FROM profile')
    },
    save({id:key,day,time,name,kcal,details='',note='',photo='',quantity=null,unit=null,density=null,protein=null,fat=null,carbs=null}) {
      validateDay(day)
      check(typeof time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),'Проверьте время.')
      name=field(name,100)
      check(name.length,'Укажите название блюда.')
      if(quantity!==null || unit!==null || density!==null){
        check(['г','мл','шт'].includes(unit),'Выберите единицу измерения.')
        check(Number.isFinite(quantity) && quantity>0 && quantity<=50000,'Проверьте количество.')
        check(Number.isFinite(density) && density>=0 && density<=50000,'Проверьте калорийность.')
        kcal=Math.round(quantity*density/(unit==='шт'?1:100)+1e-8)
      }
      const values=[day,time,name,calories(kcal,0),field(details,600),field(note,240),photo===''?'':picture(photo),quantity,unit,density,...macros([protein,fat,carbs])]
      if(key!==undefined) {
        const result=db.prepare('UPDATE meals SET day=?,time=?,name=?,kcal=?,details=?,note=?,photo=?,quantity=?,unit=?,density=?,protein=?,fat=?,carbs=? WHERE id=?').run(...values,id(key))
        check(result.changes,'Запись уже удалена.',404)
        return key
      }
      return db.prepare('INSERT INTO meals (day,time,name,kcal,details,note,photo,quantity,unit,density,protein,fat,carbs) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...values).lastInsertRowid
    },
    drink({day,change}) {
      validateDay(day)
      check(change===250 || change===-250)
      return db.prepare(`INSERT INTO water VALUES (?1,MAX(0,?2),?3)
        ON CONFLICT(day) DO UPDATE SET ml=MIN(20000,MAX(0,ml+?2)), at=MAX(at,?3) RETURNING ml`).get(day,change,change>0?Date.now():0)
    },
    delete(key) {
      check(db.prepare('DELETE FROM meals WHERE id=?').run(id(key)).changes,'Запись уже удалена.',404)
    }
  }
}
