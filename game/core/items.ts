import {bounded,give,person,type State} from './state.ts'
import type {GameData,Person} from './types'
import {learn} from './vm.ts'

export type EquipSlot='weapon'|'armor'|'train_item'
const SLOTS:EquipSlot[]=['weapon','armor','train_item']
const LABELS:Record<string,string>={attack:'攻击',defense:'防御',lightness:'轻功',poison_use:'用毒',medical:'医术',
  antidote:'解毒',fist:'拳掌',sword:'御剑',knife:'耍刀',special_weapon:'特殊兵器',hidden_weapon:'暗器',
  aptitude:'资质',max_inner:'内力上限',life:'生命',inner:'内力',max_life:'生命上限',poison:'中毒',
  stamina:'体力',morality:'品德',wugong_common:'武学常识',poison_attack:'攻击带毒',anti_poison:'抗毒',double_strike:'左右互搏',hurt:'受伤'}
export const label=(field:string)=>LABELS[field]??field
/** Upper bound for a person field: the two maxima go to 999, double strikes to 1, the rest to 100. */
const capOf=(field:string)=>field==='double_strike'?1:field==='max_life'||field==='max_inner'?999:100
const rec=(p:Person):Record<string,number>=>p as unknown as Record<string,number>
const raised=(p:Person,field:string,delta:number)=>bounded(rec(p)[field],delta,capOf(field))

/** The hero (0) and current team members may use items; everyone else is refused. */
export function member(state:State,id:number){
  return id===0||state.team.includes(id)
}
/** Who currently wears or trains this item, looking only at materialised people. */
export function userOf(state:State,item:number):number|undefined{
  for(const [id,p] of Object.entries(state.people))
    if(SLOTS.some(slot=>p[slot]===item)) return +id
  return undefined
}
/** Why an item of type 1 (gear) or 2 (manual) cannot be used, or undefined when it can.
 *  Medicines are not checked here. */
export function refusal(state:State,data:GameData,id:number,item:number):string|undefined{
  if(!member(state,id)) return '此人不在队伍里'
  const it=data.items[item]
  if(!it) return '没有这样的物品'
  if(it.type!==1&&it.type!==2) return '只能装备或修炼装备和秘籍'
  const p=person(state,data,id)
  // A manual for a skill already known below 900 points needs no other check.
  if(it.type===2&&it.skill>=0){
    const known=p.skills.find(s=>s[0]===it.skill)
    if(known&&known[1]<900) return undefined
  }
  if(it.only>=0&&id!==it.only) return '只有'+data.people[it.only].name+'能用'
  if((it.nature===0||it.nature===1)&&(p.inner_nature===0||p.inner_nature===1)&&it.nature!==p.inner_nature)
    return '内力性质不合'
  for(const [field,need] of Object.entries(it.need)){
    if(field==='aptitude'&&need<0){
      if(p.aptitude>Math.abs(need)) return '资质不能高于 '+Math.abs(need)
    }else if(rec(p)[field]<need) return label(field)+'未到 '+need
  }
  if(it.type===2&&it.skill>=0&&p.skills.length>=10) return '武功已满'
  return undefined
}
export function equip(state:State,data:GameData,id:number,item:number):boolean{
  const it=data.items[item]
  if(!it||!state.bag.has(item)||refusal(state,data,id,item)) return false
  const slot:EquipSlot|undefined=it.type===1?(it.equip===0?'weapon':it.equip===1?'armor':undefined):it.type===2?'train_item':undefined
  if(!slot) return false
  // One user per item: the previous holder loses the corresponding slot.
  const other=userOf(state,item)
  if(other!==undefined&&other!==id){
    const holder=person(state,data,other)
    for(const s of SLOTS) if(holder[s]===item) holder[s]=-1
  }
  const p=person(state,data,id)
  for(const s of SLOTS) if(s!==slot&&p[s]===item) p[s]=-1
  p[slot]=item
  if(item===93||item===78) p.sex=2
  if(it.type===2) train(state,data,id)
  return true
}
export function unequip(state:State,data:GameData,id:number,slot:EquipSlot):boolean{
  if(!member(state,id)) return false
  person(state,data,id)[slot]=-1
  return true
}
/** Eat a medicine. Returns the actual changes; nothing is taken when nothing changes. */
export function take(state:State,data:GameData,id:number,item:number):Record<string,number>{
  if(!member(state,id)) return {}
  const it=data.items[item]
  if(!it||it.type!==3||(state.bag.get(item)??0)<=0) return {}
  const p=person(state,data,id)
  const changes:Record<string,number>={}
  const apply=(field:string,delta:number)=>{
    const next=field==='life'?bounded(p.life,delta,p.max_life)
      :field==='inner'?bounded(p.inner,delta,p.max_inner):raised(p,field,delta)
    if(next!==rec(p)[field]){changes[field]=next-rec(p)[field];rec(p)[field]=next}
  }
  // Caps first: adding life or inner is then limited by the new maxima.
  for(const field of ['max_life','max_inner'] as const) if(it.add[field]) apply(field,it.add[field])
  for(const [field,delta] of Object.entries(it.add)) if(field!=='max_life'&&field!=='max_inner') apply(field,delta)
  // Wounds heal by the strength of the medicine, even at full life.
  if(it.add.life>0) apply('hurt',-Math.floor(it.add.life/10))
  if(!Object.keys(changes).length) return {}
  give(state,item,-1)
  return changes
}
/** Points needed for the next completion, or undefined with no manual or when finished. */
export function trainNeed(state:State,data:GameData,id:number):number|undefined{
  if(!member(state,id)) return undefined
  const p=person(state,data,id)
  const it=data.items[p.train_item]
  if(!it||it.type!==2||it.exp<=0) return undefined
  const coeff=7-Math.floor(p.aptitude/15)
  if(it.skill>=0){
    const known=p.skills.find(s=>s[0]===it.skill)
    if(known?known[1]>=900:p.skills.length>=10) return undefined
    const level=known?Math.floor(known[1]/100)+1:0
    return it.exp*coeff*Math.max(1,level)
  }
  if(Object.keys(it.add).every(field=>rec(p)[field]>=capOf(field))) return undefined
  return it.exp*coeff
}
/** Train while points allow. Returns how many times the manual completed. */
export function train(state:State,data:GameData,id:number):number{
  if(!member(state,id)) return 0
  const p=person(state,data,id)
  const it=data.items[p.train_item]
  if(!it||it.type!==2) return 0
  let count=0
  while(true){
    const need=trainNeed(state,data,id)
    if(need===undefined||need<=0||p.train_points<need) break
    p.train_points-=need
    count++
    if(it.skill>=0) learn(p.skills,it.skill)
    for(const field of ['max_life','max_inner'] as const) if(it.add[field]){
      const next=raised(p,field,it.add[field])
      if(next!==rec(p)[field]){
        const delta=next-rec(p)[field]
        rec(p)[field]=next
        rec(p)[field==='max_life'?'life':'inner']+=delta
      }
    }
    for(const [field,delta] of Object.entries(it.add))
      if(field!=='max_life'&&field!=='max_inner') rec(p)[field]=raised(p,field,delta)
    if(it.change===2) p.inner_nature=2
  }
  return count
}
