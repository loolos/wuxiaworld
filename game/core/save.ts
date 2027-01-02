import {initialSlots,join,newState,person,visit,type State} from './state.ts'
import type {GameData,Person,Point,Slot} from './types'

export const saveKey='wuxiaworld.save.v2'
export const legacyKey='wuxiaworld.hufei.v1'
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>

/** Only slots that differ from the tables are written, so saves stay small. */
export function serialize(state:State,data:GameData){
  const slots:Record<number,Slot[]>={}
  for(const [scene,list] of Object.entries(state.slots)){
    const base=initialSlots(data,+scene)
    const changed=list.filter((s,i)=>JSON.stringify(ordered(s))!==JSON.stringify(ordered(base[i])))
    if(changed.length) slots[+scene]=changed
  }
  return JSON.stringify({...state,bag:[...state.bag],slots})
}
const ordered=({slot,x,y,block,triggers:t,anim}:Slot)=>[slot,x,y,block,t.空格??-1,t.物品??-1,t.路过??-1,anim]

/** Figures that leave once a slot's event is over: [scene, slot of the event, figures].
 *  Versions without the original slot table never saved that they had left. */
const gone:[number,number,number[]][]=[[5,0,[1,2]],[5,6,[3,4,5]],[24,0,[1,2,3,4,5,6,7]],[50,0,[8]]]
function mergeSlots(data:GameData,scene:number,changed:Slot[]){
  const list=initialSlots(data,scene)
  for(const {slot,x,y,block,triggers,anim} of changed){
    const base=list[slot]
    if(!base) continue
    // Older versions did not know where dormant slots stand or what they look like.
    const blank=x<0&&base.x>=0
    list[slot]={slot,x:blank?base.x:x,y:blank?base.y:y,block,triggers,anim:blank?anim.map((v,i)=>v===-1?base.anim[i]:v):anim}
  }
  for(const [at,event,figures] of gone){
    if(at!==scene||list[event].triggers.路过!==undefined) continue
    for(const slot of figures) if(!changed.some(s=>s.slot===slot)) Object.assign(list[slot],{block:0,triggers:{},anim:[-1,-1,-1,0]})
  }
  return list
}
/** Main-map coordinates live in 10–470; anything else is dropped, not fatal. */
const validWorldPoint=(p:unknown):p is Point=>
  !!p&&Number.isInteger((p as Point).x)&&Number.isInteger((p as Point).y)&&
  (p as Point).x>=10&&(p as Point).x<=470&&(p as Point).y>=10&&(p as Point).y<=470
export function deserialize(text:string,data:GameData):State|undefined{
  const raw=JSON.parse(text)
  if(raw?.version!==2||!data.scenes[raw.scene]||!Number.isInteger(raw.player?.x)||!Number.isInteger(raw.player?.y)) return
  const slots:State['slots']={}
  for(const [scene,changed] of Object.entries(raw.slots)) slots[+scene]=mergeSlots(data,+scene,changed as Slot[])
  // Always complete visited: keep valid entries, then add 0, the current
  // scene, 50 when Hu Fei is along, and 5 when it has slot edits.
  const isScene=(v:unknown):v is number=>Number.isInteger(v)&&(v as number)>=0&&(v as number)<data.scenes.length
  const visited:number[]=[]
  for(const s of [...(Array.isArray(raw.visited)?raw.visited:[]),0,raw.scene,...(raw.team?.includes(1)?[50]:[]),...(raw.slots&&'5' in raw.slots?[5]:[])])
    if(isScene(s)&&!visited.includes(s)) visited.push(s)
  // Old saves predate some person fields; fill them from the data table so
  // weapon/knife etc. are never undefined.
  const people:State['people']={}
  for(const [id,saved] of Object.entries(raw.people??{})){
    const base=data.people[+id]
    if(base) people[+id]={...base,...(saved as Person)}
  }
  return {...raw,bag:new Map(raw.bag),slots,visited,people,
    opened:Array.isArray(raw.opened)?raw.opened:[],
    world:validWorldPoint(raw.world)?raw.world:undefined,
    door:validWorldPoint(raw.door)?raw.door:undefined}
}

type Legacy={
  chapter?:number,hu?:Record<string,number>,player:{x:number,y:number},slots:Slot[],yan?:Slot[],away?:boolean
  team?:number[],hero:Record<string,number>,bag:[number,number][],moralityChange?:number
}
const stats=['level','exp','life','max_life','inner','max_inner','stamina','hurt','attack','defense','lightness','train_points','item_train_points','fame'] as const
function copyStats(to:Person,from:Record<string,number>){
  for(const key of stats) if(Number.isFinite(from[key])) to[key]=from[key]
}
/** Reads the first public save format. `replay` applies finished visits to the shared scenes. */
export function migrate(text:string,data:GameData,replay:(state:State,data:GameData,chapter:number)=>void):State|undefined{
  const old:Legacy=JSON.parse(text)
  if(!old||!Array.isArray(old.slots)||!Number.isInteger(old.player?.x)||!Number.isInteger(old.player?.y)) return
  const state=newState({scene:old.away?50:0,player:old.player})
  state.slots[0]=mergeSlots(data,0,old.slots)
  if(old.yan) state.slots[50]=mergeSlots(data,50,old.yan)
  const hero=person(state,data,0)
  if(old.team?.includes(1)){
    join(state,data,1)
    replay(state,data,Math.max(0,old.chapter??0))
    if(old.hu) copyStats(person(state,data,1),old.hu)
  }
  // Replaying repeats rewards, so the old numbers win. The first version never
  // handed over what Hu Fei carries, so those items are added on top.
  const carried=state.team.length?data.people[1].items:[]
  state.bag=new Map(old.bag)
  for(const [item,count] of carried) state.bag.set(item,(state.bag.get(item)??0)+count)
  copyStats(hero,old.hero)
  hero.morality=Math.max(0,Math.min(100,data.people[0].morality+(old.moralityChange??0)))
  state.scene=old.away?50:0
  state.player={...old.player}
  visit(state,0)
  visit(state,state.scene)
  if(state.team.includes(1)) visit(state,50)
  return state
}
export function loadSave(store:Store,data:GameData,replay:(state:State,data:GameData,chapter:number)=>void){
  const text=store.getItem(saveKey)
  if(text) return deserialize(text,data)
  const old=store.getItem(legacyKey)
  if(old) return migrate(old,data,replay)
}
export function clearSave(store:Store){
  store.removeItem(saveKey)
  store.removeItem(legacyKey)
}
