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
for(let i=0;i<2;i++) add('face'+i,'HDGRP',i)
const events = Object.fromEntries(read('kdef/events.jsonl').toString().trim().split('\n').map(line=>JSON.parse(line))
  .filter(e=>[1,2,7,13,832].includes(e.event)).map(e=>[e.event,e.instructions]))
const talk = Object.fromEntries([...read('talk/talk.txt').toString().matchAll(/^\[(\d+)\] (.*)$/gm)]
  .filter(m=>+m[1]<=18).map(m=>[m[1],m[2].replaceAll('*','')]))
const data={npc:'胡斐',map:'data:image/png;base64,'+read('maps/scenes/scene_000.png').toString('base64'),frames,events,talk,scene:json('flow/scenes.json')[0],items:json('data/thing.json').map(t=>t.name)}
export default defineConfig({define:{GAME:JSON.stringify(data)}})
