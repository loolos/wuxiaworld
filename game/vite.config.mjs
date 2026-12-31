import {readFileSync} from 'node:fs'
import {defineConfig} from 'vite'

const read = path => readFileSync(new URL('../'+path,import.meta.url))
const json = path => JSON.parse(read(path))
const report = json('sprites/report.json')
const frames = {}
function add(key, set, id) {
  const {file,xoff,yoff} = report[set].entries.find(f=>f.slot===id)
  frames[key]={xoff,yoff,url:'data:image/png;base64,'+read('sprites/'+set+'/'+file).toString('base64')}
}
for(let i=2501;i<=2528;i++) add(i,'MMAP',i)
for(let i=0;i<5;i++) add('face'+i,'HDGRP',i)
add('face97','HDGRP',97)
const events = Object.fromEntries(read('kdef/events.jsonl').toString().trim().split('\n').map(line=>JSON.parse(line))
  .filter(e=>[1,2,3,4,5,6,7,8,9,10,11,13,20,22,23,24,28,30,32,33,39,41,832,833,834].includes(e.event)).map(e=>[e.event,e.instructions]))
const talk = Object.fromEntries([...read('talk/talk.txt').toString().matchAll(/^\[(\d+)\] (.*)$/gm)]
  .filter(m=>+m[1]<=168).map(m=>[m[1],m[2].replaceAll('*','')]))
const people=json('data/person.json').slice(0,105).map((p,i)=>{
  if(i>4 && i<101) return null
  const skill=json('data/wugong.json')[p.wugong_1]
  const level=1+Math.floor(p.wugong_level_1/100)
  if(i===2) return {name:p.name}
  if(i<=4||i===101) for(let f=0;f<10;f++) add('fight'+p.head+'-'+f,'FIGHT'+String(p.head).padStart(3,'0'),4+10*(i?0:3)+f)
  return {...p,skill:skill.name,power:skill['attack_'+level],cost:skill.inner_cost*Math.ceil(level/2)}
})
const wars=json('data/war.json').filter(w=>[0,1,2,3,4,7].includes(w.id))
const yan=json('flow/scenes.json')[50].slots.filter(s=>[0,2,3,4].includes(s.slot))
// The initial export omits dormant slots written by event 20.
for(const slot of [1,7,8]) yan.push({slot,x:-1,y:-1,triggers:{},block:0,anim:[-1,-1,-1,0]})
const scenes=json('flow/scenes.json')
const data={locations:{yan,miao:scenes[24].slots,medicine:scenes[49].slots},blade:json('data/wugong.json')[67],yan,people,wars,npc:'胡斐',frames,events,talk,scene:json('flow/scenes.json')[0],items:json('data/thing.json').map(t=>t.name)}
export default defineConfig({define:{GAME:JSON.stringify(data)}})
