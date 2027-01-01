// Explains how the original scripts lead to an event, so nobody has to read the big files.
//   node tools/trace.mjs 644          shortest trigger chain that ends in event 644
//   node tools/trace.mjs event 644    one script in readable form
//   node tools/trace.mjs scene 63     every trigger that a scene can hold
//   node tools/trace.mjs item 135     where an item comes from and which scripts need it
//   node tools/trace.mjs person 38    how someone joins the team
//   node tools/trace.mjs books        one summary per novel
import {pathToFileURL} from 'node:url'
import {loadData} from '../build/data.mjs'
import {missing} from '../core/vm.ts'

const data=loadData()
const keys=['空格','物品','路过']
const scene=n=>data.scenes[n]?.name+'('+n+')'
const item=n=>data.items[n].name+'('+n+')'
const person=n=>data.people[n]?.name+'('+n+')'
const say=n=>(data.talk[n]??'').slice(0,40)

/** locations: event -> Map("scene/slot/trigger" -> event that wrote it, or 0 for the start).
 *  Conditions are ignored, so this shows what could happen, not what must. */
function explore(){
  const places=new Map(),slots=new Map(),queue=[],additions=[]
  // `line` lists the additive edits behind a value. Each script may add to a slot only once.
  const add=(event,s,slot,key,from,line=[])=>{
    if(!data.events[event]||event<=0) return
    const at=s+'/'+slot+'/'+key
    if(!places.has(event)) places.set(event,new Map())
    if(places.get(event).has(at)) return
    places.get(event).set(at,from)
    if(!slots.has(at)) slots.set(at,new Map())
    slots.get(at).set(event,line)
    queue.push([event,s,slot])
    for(const edit of additions) if(edit.at===at) raise(edit,event,line)
  }
  const raise=(edit,value,line)=>{
    if(line.includes(edit.id)) return
    const [s,slot,key]=edit.at.split('/')
    add(value+edit.by,+s,+slot,key,edit.event,[...line,edit.id])
  }
  data.scenes.forEach((s,id)=>s.slots.forEach(slot=>keys.forEach(key=>slot.triggers[key]&&add(slot.triggers[key],id,slot.slot,key,0))))
  const done=new Set()
  for(const [event,s,own] of queue) data.events[event].forEach(([op,a,b,...c],n)=>{
    const target=a===-2?s:a,slot=b===-2?own:b
    if(op===3) keys.forEach((key,k)=>c[2+k]>0&&add(c[2+k],target,slot,key,event))
    if(op===26) keys.forEach((key,k)=>{
      const edit={event,by:c[k],at:target+'/'+slot+'/'+key,id:event+'#'+n}
      if(!c[k]||done.has(edit.id+edit.at)) return
      done.add(edit.id+edit.at)
      additions.push(edit)
      for(const [value,line] of [...slots.get(edit.at)??[]]) raise(edit,value,line)
    })
  })
  return places
}
const places=explore()
export function chain(goal){
  const previous=new Map(),queue=[]
  for(const [event,at] of places) if([...at.values()].includes(0)){previous.set(event,0);queue.push(event)}
  const next=new Map()
  for(const [event,at] of places) for(const from of at.values()) if(from){
    if(!next.has(from)) next.set(from,[])
    next.get(from).push(event)
  }
  for(const event of queue) for(const n of next.get(event)??[]) if(!previous.has(n)){previous.set(n,event);queue.push(n)}
  if(!previous.has(goal)) return []
  const path=[]
  for(let e=goal;e;e=previous.get(e)) path.unshift(e)
  return path
}
export const where=event=>[...places.get(event)?.keys()??[]].map(at=>{const [s,slot,key]=at.split('/');return {scene:+s,slot:+slot,key}})
function line([op,...a]){
  switch(op){
    case 1: return (a[1]?data.people.find(p=>p.head===a[1])?.name??'头像'+a[1]:'主角')+'：'+say(a[0])
    case 2: case 32: return '物品 '+item(a[0])+' '+(a[1]>0?'+':'')+a[1]
    case 3: return '改槽 场景'+(a[0]===-2?'当前':a[0])+' 槽'+(a[1]===-2?'自身':a[1])+' 触发['+a.slice(4,7)+'] 位置['+a.slice(11)+']'
    case 4: return '若使用 '+item(a[0])
    case 5: return '询问应战'
    case 6: return '战斗 '+a[0]+' '+data.wars[a[0]].name
    case 7: return '结束'
    case 9: return '询问入队'
    case 10: return '入队 '+person(a[0])
    case 11: return '询问歇息'
    case 15: return '战败'
    case 16: return '若队中有 '+person(a[0])
    case 17: return '改贴图 场景'+(a[0]===-2?'当前':a[0])+' 层'+a[1]+' ('+a[2]+','+a[3]+') → '+a[4]
    case 18: case 43: return '若持有 '+item(a[0])
    case 20: return '若队伍已满'
    case 21: return '离队 '+person(a[0])
    case 26: return '触发编号增加 场景'+(a[0]===-2?'当前':a[0])+' 槽'+a[1]+' ['+a.slice(2)+']'
    case 28: return '若 '+person(a[0])+' 品德在 '+a[1]+'–'+a[2]
    case 29: return '若 '+person(a[0])+' 攻击在 '+a[1]+'–'+a[2]
    case 31: return '若银两 ≥ '+a[0]
    case 33: return '学武 '+person(a[0])+' '+data.skills[a[1]]?.name
    case 36: return '若主角性别为 '+a[0]
    case 37: return '品德 '+(a[0]>0?'+':'')+a[0]
    case 39: return '开放场景 '+scene(a[0])
    case 42: return '若队中有女性'
    case 50: return '若同时持有 '+a.slice(0,5).map(item).join('、')
    case 55: return '若槽'+a[0]+' 触发为 '+a[1]
    case 56: return '声望 +'+a[0]
    case 60: return '若场景'+(a[0]===-2?'当前':a[0])+' 槽'+a[1]+' 贴图为 '+a[2]
    case 61: return '若十四书已放完'
    default: return '操作码 '+op+' ['+a+']'+(missing.has(op)?'（未实现）':'')
  }
}
const plain=new Set([0,8,13,14,19,24,25,27,30,40,44,66,67])
export const readable=event=>data.events[event].filter(i=>!plain.has(i[0])).map(line)
const gates=new Set([4,6,9,10,16,18,20,21,28,29,31,36,42,43,50,55,60,61])
export const needs=event=>data.events[event].filter(i=>gates.has(i[0])||missing.has(i[0])).map(line)
const carriers=i=>{const c=data.people.flatMap((p,n)=>p.items.some(t=>t[0]===i)?[person(n)]:[]);return c.length?'；随身携带 '+c.join('、'):''}
const spot=event=>where(event).slice(0,3).map(w=>scene(w.scene)+' 槽'+w.slot+' '+w.key).join(' / ')+(where(event).length>3?' 等':'')
export function describe(goal){
  const path=chain(goal)
  return path.length?path.map((e,i)=>`${i+1}. 事件 ${e} · ${spot(e)}`+(needs(e).length?'\n   '+needs(e).join('；'):'')).join('\n'):'静态分析找不到来源'
}
/** Items and companions that the scripts on the way ask for. */
export function wants(path){
  const items=new Set(),people=new Set()
  for(const e of path) for(const [op,...a] of data.events[e]){
    if([4,18,43].includes(op)) items.add(a[0])
    if(op===50) a.slice(0,5).forEach(i=>items.add(i))
    if(op===16&&a[0]) people.add(a[0])
  }
  return {items:[...items],people:[...people]}
}
export const joins=id=>Object.keys(data.events).map(Number).filter(e=>data.events[e].some(i=>i[0]===10&&i[1]===id))
const books=Array.from({length:14},(_,i)=>144+i)
export const sources=id=>Object.keys(data.events).map(Number).filter(e=>data.events[e].some(([op,a,b])=>[2,32].includes(op)&&a===id&&b>0))
export {data,books,places}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [kind,value]=process.argv.length>3?process.argv.slice(2):[/^\d+$/.test(process.argv[2]??'')?'chain':process.argv[2],process.argv[2]]
  const n=+value
  if(kind==='chain') console.log(describe(n))
  else if(kind==='event') console.log('位置 '+spot(n)+'\n'+readable(n).join('\n'))
  else if(kind==='scene'){
    const now=new Map(data.scenes[n].slots.map(s=>[s.slot,s]))
    console.log(scene(n)+' 入口 '+JSON.stringify(data.scenes[n].entry)+' 出口 '+JSON.stringify(data.scenes[n].exits))
    for(const e of [...places.keys()].sort((a,b)=>a-b)) for(const w of where(e)) if(w.scene===n)
      console.log(`事件 ${e} 槽${w.slot} ${w.key} `+(now.has(w.slot)?`(${now.get(w.slot).x},${now.get(w.slot).y})`:'坐标由脚本给出')+' '+(needs(e).join('；')||readable(e)[0]||''))
  }
  else if(kind==='item'){
    console.log(item(n)+'\n来源事件 '+sources(n)+'\n随身携带 '+data.people.flatMap((p,i)=>p.items.some(t=>t[0]===n)?[person(i)]:[]))
    console.log('需要它的事件 '+Object.keys(data.events).filter(e=>data.events[e].some(i=>[4,18,43].includes(i[0])&&i[1]===n||i[0]===50&&i.slice(1,6).includes(n))))
  }
  else if(kind==='person') for(const e of joins(n)) console.log(person(n)+' 入队 ← 事件 '+e+'\n'+describe(e)+'\n')
  else if(kind==='books') for(const b of books) for(const e of sources(b)){
    console.log('## '+item(b)+' ← 事件 '+e+'\n'+describe(e))
    const {items,people}=wants(chain(e))
    for(const i of items) console.log('   需要 '+item(i)+'：来源事件 '+(sources(i).map(e=>e+'@'+spot(e)).join('、')||'无')+carriers(i))
    for(const p of people) console.log('   需要 '+person(p)+'：入队事件 '+joins(p).map(e=>e+'@'+spot(e)).join('、'))
    console.log()
  }
  else console.log('用法见文件开头')
}
