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
const events = Object.fromEntries(read('kdef/events.jsonl').toString().trim().split('\n').map(line=>JSON.parse(line))
  .filter(e=>[1,2,3,4,5,6,7,8,9,10,11,13,20,22,23,24,832,833,834].includes(e.event)).map(e=>[e.event,e.instructions]))
const talk = Object.fromEntries([...read('talk/talk.txt').toString().matchAll(/^\[(\d+)\] (.*)$/gm)]
  .filter(m=>+m[1]<=65).map(m=>[m[1],m[2].replaceAll('*','')]))
const people=json('data/person.json').slice(0,5).map((p,i)=>{
  const skill=json('data/wugong.json')[p.wugong_1]
  const level=1+Math.floor(p.wugong_level_1/100)
  if(i===2||i===3) return null
  for(let f=0;f<10;f++) add('fight'+i+'-'+f,'FIGHT00'+i,4+10*(i?0:3)+f)
  return {...p,skill:skill.name,power:skill['attack_'+level],cost:skill.inner_cost*Math.ceil(level/2)}
})
const wars=json('data/war.json').filter(w=>[0,1,7].includes(w.id))
const yan=json('flow/scenes.json')[50].slots.filter(s=>[0,2,3,4].includes(s.slot))
// The initial export omits dormant slots written by event 20.
for(const slot of [1,7,8]) yan.push({slot,x:-1,y:-1,triggers:{},block:0,anim:[-1,-1,-1,0]})
const data={yan,people,wars,npc:'胡斐',frames,events,talk,scene:json('flow/scenes.json')[0],items:json('data/thing.json').map(t=>t.name)}
export default defineConfig({define:{GAME:JSON.stringify(data)}})
