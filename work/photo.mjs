// Real check of photo recognition: node work/photo.mjs [photo.jpg]. Spends Claude usage.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { analyze } from '../vision.mjs'

const file=process.argv[2] ?? join(import.meta.dirname,'plate.jpg')
console.time('time')
const r=await analyze('data:image/jpeg;base64,'+readFileSync(file).toString('base64'),process.argv[3] ?? '')
console.timeEnd('time')
console.log(r)
assert.ok(r.name && r.kcal>0 && r.quantity>0)
