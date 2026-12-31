import type {Slot} from './engine'
import type {Fighter} from './battle'

// Each visit runs one script. Commit progress only after the last line.
export const visits=[
  {id:28,label:'追查阎基',place:'阎基居',map:'yan',x:21,y:19,slot:1},
  {id:30,label:'驰援苗家',place:'苗人凤居',map:'miao',x:35,y:31,slot:0},
  {id:39,label:'药王庄求医',place:'药王庄',map:'medicine',x:29,y:22,slot:2},
  {id:41,label:'交七心海棠',place:'药王庄',map:'medicine',x:29,y:22,slot:2,item:158},
  {id:32,label:'为苗大侠治眼',place:'苗人凤居',map:'miao',x:34,y:31,slot:8,item:137},
  {id:33,label:'胡苗决战',place:'苗人凤居',map:'miao',x:34,y:31,slot:8}
]
export function visitSlots(initial:Slot[]){
  // Dormant slots (including the healed NPC) are absent from the initial export.
  return Array.from({length:11},(_,slot)=>structuredClone(initial.find(s=>s.slot===slot)??
    {slot,x:-1,y:-1,triggers:{},block:0,anim:[-1,-1,-1,0]}))
}
export function ready(index:number,bag:Map<number,number>){
  const visit=visits[index]
  return !!visit && (!visit.item || bag.has(visit.item))
}
export function recover(p:Fighter){
  p.life=p.max_life
  p.stamina=100
  p.inner=p.max_inner
}
