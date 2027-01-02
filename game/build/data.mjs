// Turns the decoded repository files into one compact data object plus the
// list of images the playable content needs. Shared by Vite and the tests.
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const root=new URL('../../',import.meta.url)
const read=path=>readFileSync(new URL(path,root),'utf8')
const json=path=>JSON.parse(read(path))
const seq=n=>Array.from({length:n},(_,i)=>i+1)
export const pad=(n,size)=>String(n).padStart(size,'0')
const personKeys=['head','name','sex','level','exp','life','max_life','life_growth','hurt','poison','stamina','inner','max_inner',
  'inner_nature','attack','defense','lightness','train_points','item_train_points','aptitude','fame','morality','poison_use',
  'medical','antidote','anti_poison','fist','sword','knife','special_weapon','hidden_weapon','wugong_common','poison_attack',
  'double_strike','weapon','armor','train_item']

const addMap=[['add_life','life'],['add_max_life','max_life'],['add_antidote','poison'],['add_antidote2','antidote'],
  ['add_anti_poison','anti_poison'],['add_inner','inner'],['add_max_inner','max_inner'],['add_poison_use','poison_use'],
  ['add_poison_attack','poison_attack'],['add_stamina','stamina'],['add_attack','attack'],['add_defense','defense'],
  ['add_lightness','lightness'],['add_medical','medical'],['add_wugong_common','wugong_common'],['add_morality','morality'],
  ['add_fist','fist'],['add_sword','sword'],['add_knife','knife'],['add_special','special_weapon'],['add_hidden','hidden_weapon'],
  ['add_attack_times','double_strike']]
const needMap=[['need_attack','attack'],['need_lightness','lightness'],['need_poison_use','poison_use'],['need_medical','medical'],
  ['need_antidote','antidote'],['need_fist','fist'],['need_sword','sword'],['need_knife','knife'],['need_special','special_weapon'],
  ['need_hidden','hidden_weapon'],['need_aptitude','aptitude'],['need_inner','max_inner']]
const mapped=(t,pairs)=>Object.fromEntries(pairs.filter(([orig])=>t[orig]).map(([orig,field])=>[field,t[orig]]))
function item(t){
  return {name:t.name,desc:t.desc,type:t.type,equip:t.equip_type,skill:t.learn_wugong,only:t.only_train_person,
    exp:t.need_exp,nature:t.need_inner_nature,change:t.change_inner_nature,add:mapped(t,addMap),need:mapped(t,needMap)}
}
function person(p){
  const out=Object.fromEntries(personKeys.map(k=>[k,p[k]]))
  // Skill id 0 marks an empty slot. Item slots need a positive count and id.
  out.skills=seq(10).filter(i=>p['wugong_'+i]>0).map(i=>[p['wugong_'+i],p['wugong_level_'+i]])
  out.items=seq(4).filter(i=>p['item_'+i]>0 && p['item_count_'+i]>0).map(i=>[p['item_'+i],p['item_count_'+i]])
  out.anim=seq(5).map(i=>p['anim_frames_'+i])
  return out
}
/** Where people arrive on foot, the cells that lead outside, and the main-map gates. */
function door(s){
  if(!s) return {entry:{x:-1,y:-1},exits:[],gates:[]}
  const cells=new Map(seq(3).map(i=>[s['exit_x'+i]+','+s['exit_y'+i],{x:s['exit_x'+i],y:s['exit_y'+i]}]))
  // entry_x1/y1 and entry_x2/y2 are main-map coordinates; the two may be the same cell.
  const gates=new Map([[s.entry_x1,s.entry_y1],[s.entry_x2,s.entry_y2]].filter(([x,y])=>x>0&&y>0).map(([x,y])=>[x+','+y,{x,y}]))
  return {entry:{x:s.in_x,y:s.in_y},exits:[...cells.values()].filter(p=>p.x>0&&p.y>0),gates:[...gates.values()]}
}
const grid=name=>{
  const raw=gunzipSync(readFileSync(new URL('maps/grids/'+name+'.dat',root)))
  return new Int16Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
}
/** The slots of one scene that hold anything, dormant ones included. */
function slotTable(table,scene){
  return Array.from({length:200},(_,slot)=>{
    const [block,,space,item,step,current,last,first,delay,x,y]=table.subarray((scene*200+slot)*11,(scene*200+slot+1)*11)
    const triggers={}
    if(space>0) triggers.空格=space
    if(item>0) triggers.物品=item
    if(step>0) triggers.路过=step
    return {slot,x,y,block,triggers,anim:[current,last,first,delay]}
  }).filter(s=>s.x>0||s.y>0)
}
export function loadData(){
  const report=json('sprites/report.json')
  const table=grid('slots')
  const doors=json('data/scene.json')
  return {
    people:json('data/person.json').map(person),
    items:json('data/thing.json').map(item),
    skills:json('data/wugong.json').map(w=>({name:w.name,type:w.type,cost:w.inner_cost,power:seq(10).map(i=>w['attack_'+i]),
      area:w.attack_range,range:seq(10).map(i=>w['move_range_'+i]),blast:seq(10).map(i=>w['kill_range_'+i]),effect:w.anim_sfx,
      poison:w.poison_points,drains:w.damage_type===1,drain:seq(10).map(i=>w['drain_inner_'+i])})),
    wars:json('data/war.json').map(w=>({name:w.name,map:w.map,exp:w.exp,
      ours:seq(6).map(i=>Math.max(w['manual_'+i],w['auto_'+i])).filter(id=>id>=0),
      forced:w.auto_1>=0,
      places:seq(6).filter(i=>w.auto_1<0||w['auto_'+i]>=0).map(i=>({x:w['my_x'+i],y:w['my_y'+i]})),
      enemies:seq(20).map(i=>w['enemy_'+i]).filter(id=>id>=0),
      enemyPlaces:seq(20).filter(i=>w['enemy_'+i]>=0).map(i=>({x:w['enemy_x'+i],y:w['enemy_y'+i]}))})),
    scenes:json('flow/scenes.json').map(s=>({name:s.name,...door(doors[s.scene]),slots:slotTable(table,s.scene)})),
    events:Object.fromEntries(read('kdef/events.jsonl').trim().split('\n').map(line=>{
      const {event,instructions}=JSON.parse(line)
      return [event,instructions.map(({op,args})=>[op,...args])]
    })),
    talk:Object.fromEntries([...read('talk/talk.txt').matchAll(/^\[(\d+)\] (.*)$/gm)].map(m=>[m[1],m[2].replaceAll('*','')])),
    walkers:Object.fromEntries(report.MMAP.entries.filter(e=>e.slot>=2501&&e.slot<=2528).map(e=>[e.slot,[e.xoff,e.yoff]])),
    grids:grid('scenes'),
    fields:grid('wars')
  }
}
const atlasPath=id=>`game/content/scenes/scene_${pad(id,3)}.png`
/** Tile tables of the playable scenes: {tiles:[[sx,sy,w,h,xoff,yoff]], index:{"picid>>1":tile}}. */
export function atlases(playable){
  return Object.fromEntries(playable.scenes.map(id=>{
    const {tiles,index}=json(atlasPath(id).replace('.png','.json'))
    return [id,{tiles,index}]
  }))
}
/** Images are keyed by repository path. `playable` comes from content/playable.json. */
export function imagePaths(data,playable){
  const paths=new Set()
  for(const id of playable.scenes) paths.add(atlasPath(id))
  for(let i=2501;i<=2528;i++) paths.add(`sprites/MMAP/${i}.png`)
  // Item icons: sprites/MMAP/3501 + item id, for all 200 items.
  for(let i=3501;i<=3700;i++) paths.add(`sprites/MMAP/${i}.png`)
  for(const file of readdirSync(new URL('sprites/HDGRP/',root))) if(file.endsWith('.png')) paths.add('sprites/HDGRP/'+file)
  const fighters=new Set(playable.fighters)
  for(const id of playable.wars){
    paths.add(`maps/war/war_${pad(data.wars[id].map,3)}.png`)
    for(const p of data.wars[id].enemies) fighters.add(p)
  }
  for(const id of fighters) for(const dir of [1,2]) for(const path of fightFrames(data.people[id],dir)) paths.add(path)
  return [...paths]
}
/** FIGHT sheets hold four directions per attack type: ↗ ↘ ↖ ↙. */
export function fightFrames(p,dir){
  const type=p.anim.findIndex(n=>n>0)
  const n=p.anim[type]
  return Array.from({length:n},(_,i)=>`sprites/FIGHT${pad(p.head,3)}/${pad(dir*n+i,4)}.png`)
}
