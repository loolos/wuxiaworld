// Group battles on a grid. Only rules: no drawing, no timing. ui code asks what is possible,
// calls `move` and `act`, and plays back the events that `act` returns.
import {damage,gearOf,lightnessOf,settle,type Fighter} from './battle.ts'
import {member,take} from './items.ts'
import {person,type State} from './state.ts'
import type {GameData,Person,Point} from './types'

/** Own rules, tuned so that every battle of the playable story can be won on automatic. */
export const RULES={
  /** Walking range: lightness / 15 + 1, at least 2. The original has no + 1. */
  minSteps:2,maxSteps:8,
  /** Guarding costs inner force, lets this share of damage through, and hits back once at
   *  every neighbour that attacks, free of charge. It lasts until the next own turn. */
  guardCost:5,guardShare:.12,
  /** Automatic fighters guard when one round of attacks could cost this share of full life. */
  fear:.1,
  attackStamina:10,
  /** From this round on rest only brings back stamina, so that every battle ends. */
  tired:100
}
export type Unit={
  id:number,who:number,person:Person,side:0|1,x:number,y:number
  /** Index into directions: ↘ ↙ ↖ ↗, as in State. */
  face:number
  gear:ReturnType<typeof gearOf>
  guard:boolean,waited:boolean,exp:number
}
export type Battle={
  war:number,map:number,units:Unit[],round:number
  /** Unit ids that still act this round. The first one is on turn. */
  queue:number[]
  won?:boolean
}
export type Move={
  /** Position in the person's skill list, or -1 for a bare-handed blow. */
  slot:number,skill:number,name:string,level:number,power:number,cost:number
  /** 0 one cell, 1 straight line, 2 cross around the fighter, 3 square around a cell. */
  area:number,range:number,blast:number
}
export type Action=
  | {type:'attack',slot:number,target:Point}
  | {type:'guard'}|{type:'rest'}|{type:'wait'}
  | {type:'item',item:number}
export type BattleEvent=
  | {type:'attack',by:number,move:Move,cells:Point[]}
  | {type:'hit',by:number,to:number,amount:number,counter:boolean,guarded:boolean}
  | {type:'drain',by:number,to:number,amount:number}
  | {type:'poison',to:number,amount:number}
  | {type:'guard'|'rest'|'wait',by:number}
  | {type:'item',by:number,item:number,changes:Record<string,number>}
  | {type:'suffer',to:number,amount:number}
  | {type:'down',to:number}

const steps4=[[1,0],[0,1],[-1,0],[0,-1]]
const same=(a:Point,b:Point)=>a.x===b.x&&a.y===b.y
export const distance=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
const alive=(u:Unit)=>u.person.life>0
const water=(t:number)=>t>=179&&t<=190||t===261||t===511||t>=224&&t<=232||t>=662&&t<=674

/** Picid of a battlefield cell. Layer 0 is the ground, 1 the buildings. */
export const fieldAt=(data:GameData,map:number,layer:number,x:number,y:number)=>
  data.fields[((map*2+layer)*64+y)*64+x]
export function solid(data:GameData,map:number,{x,y}:Point){
  if(x<0||y<0||x>63||y>63) return true
  const ground=fieldAt(data,map,0,x,y)
  return fieldAt(data,map,1,x,y)>0||ground<=0||water(ground>>1)
}
export const unitAt=(b:Battle,p:Point)=>b.units.find(u=>alive(u)&&same(u,p))
export const onTurn=(b:Battle)=>b.won===undefined?b.units[b.queue[0]]:undefined

/** At most six fight for us. */
export const limit=6
export function setup(state:State,data:GameData,war:number,ours:number[],rng=Math.random):Battle{
  const {map,places,enemies,enemyPlaces}=data.wars[war]
  const b:Battle={war,map,units:[],round:0,queue:[]}
  const add=(who:number,p:Person,side:0|1,at:Point)=>{
    // One original war puts two enemies on the same cell.
    const spot=unitAt(b,at)?steps4.map(([x,y])=>({x:at.x+x,y:at.y+y})).find(q=>!solid(data,map,q)&&!unitAt(b,q))!:at
    b.units.push({id:b.units.length,who,person:p,side,x:spot.x,y:spot.y,face:side?0:2,gear:gearOf(p,data.items),guard:false,waited:false,exp:0})
  }
  ours.slice(0,limit).forEach((id,i)=>add(id,person(state,data,id),0,places[i]))
  enemies.forEach((id,i)=>add(id,structuredClone(data.people[id]),1,enemyPlaces[i]))
  for(const u of b.units){
    const foe=nearest(b,u)
    if(foe) u.face=facing(u,foe)
  }
  nextRound(b,rng)
  return b
}
const foesOf=(b:Battle,u:Unit)=>b.units.filter(o=>alive(o)&&o.side!==u.side)
function nearest(b:Battle,u:Unit){
  return foesOf(b,u).sort((p,q)=>distance(u,p)-distance(u,q))[0]
}
/** The direction index that points from one cell to another. */
export function facing(from:Point,to:Point){
  const dx=to.x-from.x,dy=to.y-from.y
  return Math.abs(dx)>=Math.abs(dy)?dx>=0?0:2:dy>=0?1:3
}
const speed=(u:Unit)=>lightnessOf({...u.person,gear:u.gear} as Fighter)
function nextRound(b:Battle,rng:()=>number):BattleEvent[]{
  const events:BattleEvent[]=[]
  if(b.round) for(const u of b.units) if(alive(u)){
    const loss=Math.min(u.person.life-1,Math.floor(u.person.hurt/20)+Math.floor(u.person.poison/10))
    if(loss>0){
      u.person.life-=loss
      events.push({type:'suffer',to:u.id,amount:loss})
    }
  }
  b.round++
  b.queue=b.units.filter(alive).map(u=>({id:u.id,order:speed(u)*10+Math.floor(rng()*10)}))
    .sort((p,q)=>q.order-p.order).map(o=>o.id)
  for(const u of b.units) u.waited=false
  return events
}

export const stepsOf=(u:Unit)=>Math.max(RULES.minSteps,Math.min(RULES.maxSteps,Math.floor(speed(u)/15)+1))
export type Spot=Point&{steps:number,from?:Spot}
/** Cells the unit can walk to, its own first. Walking ends next to an enemy. */
export function reach(b:Battle,data:GameData,u:Unit):Spot[]{
  const seen=new Set([u.y*64+u.x]),spots:Spot[]=[{x:u.x,y:u.y,steps:0}],max=stepsOf(u)
  for(const s of spots){
    if(s.steps>=max) continue
    if(s.steps && steps4.some(([x,y])=>{const o=unitAt(b,{x:s.x+x,y:s.y+y});return o&&o.side!==u.side})) continue
    for(const [dx,dy] of steps4){
      const p={x:s.x+dx,y:s.y+dy},key=p.y*64+p.x
      if(seen.has(key)||solid(data,b.map,p)||unitAt(b,p)) continue
      seen.add(key)
      spots.push({...p,steps:s.steps+1,from:s})
    }
  }
  return spots
}
/** Walks there and returns the cells on the way. Before `act`, it may be undone by moving back. */
export function move(b:Battle,data:GameData,u:Unit,to:Point):Point[]{
  let spot=reach(b,data,u).find(s=>same(s,to))
  if(!spot) throw Error('走不到那里')
  const path:Point[]=[]
  for(;spot?.from;spot=spot.from) path.unshift({x:spot.x,y:spot.y})
  for(const p of path){
    u.face=facing(u,p)
    u.x=p.x
    u.y=p.y
  }
  return path
}

const levelOf=(points:number)=>Math.min(10,1+Math.floor(points/100))
/** The skills of a unit as they would work now. Low inner force lowers the power, not the range. */
export function movesOf(data:GameData,u:Unit):Move[]{
  const moves=u.person.skills.map(([id,points],slot)=>{
    const s=data.skills[id],own=levelOf(points)
    const level=s.cost?Math.min(own,Math.floor(u.person.inner/s.cost)*2):own
    return {slot,skill:id,name:s.name,level,power:level?s.power[level-1]:0,cost:s.cost*Math.ceil(level/2),
      area:s.area,range:s.range[own-1],blast:s.blast[own-1]}
  })
  return moves.length?moves:[{slot:-1,skill:-1,name:'普通攻击',level:1,power:0,cost:0,area:0,range:1,blast:0}]
}
/** Cells hit when aiming at `target`. */
export function area(m:Move,from:Point,target:Point):Point[]{
  if(m.area===0) return [{x:target.x,y:target.y}]
  const cells:Point[]=[]
  if(m.area===3){
    for(let y=target.y-m.blast;y<=target.y+m.blast;y++) for(let x=target.x-m.blast;x<=target.x+m.blast;x++) cells.push({x,y})
    return cells
  }
  const face=facing(from,target)
  for(const [dx,dy] of m.area===2?steps4:[steps4[face]])
    for(let i=1;i<=m.range;i++) cells.push({x:from.x+dx*i,y:from.y+dy*i})
  return cells
}
/** Every cell worth aiming at from a place: each of them hits at least one enemy. */
export function aims(b:Battle,u:Unit,m:Move,from:Point=u):Point[]{
  const foes=foesOf(b,u)
  let cells:Point[]
  if(m.area===2) cells=[{x:from.x,y:from.y}]
  else if(m.area===1) cells=steps4.map(([x,y])=>({x:from.x+x,y:from.y+y}))
  else{
    const near=new Map<number,Point>()
    for(const f of foes) for(const p of area({...m,area:3},f,f)) if(distance(from,p)<=m.range) near.set(p.y*64+p.x,p)
    cells=[...near.values()]
  }
  return cells.filter(t=>area(m,from,t).some(p=>foes.some(f=>same(f,p))))
}
/** Living experts on a side add their knowledge to everybody's attack and defense. */
const knowledge=(b:Battle,side:number)=>b.units.reduce((n,u)=>n+(alive(u)&&u.side===side&&u.person.wugong_common>80?u.person.wugong_common:0),0)
function blow(b:Battle,u:Unit,at:Point,to:Unit,toAt:Point,m:Move,rng:()=>number){
  const a={...u.person,skill:m.name,power:m.power,cost:0,gear:{...u.gear,attack:u.gear.attack+knowledge(b,u.side)}}
  const d={...to.person,skill:'',power:0,cost:0,gear:{...to.gear,defense:to.gear.defense+knowledge(b,to.side)}}
  return damage(a,d,Math.max(1,distance(at,toAt)),rng)
}
const strongest=(data:GameData,u:Unit)=>movesOf(data,u).reduce((p,q)=>q.power>p.power?q:p)

/** Only the hero and the team may use the bag. Some wars are fought by others alone. */
export const canUseItems=(state:State,u:Unit)=>!u.side&&member(state,u.who)

/** Ends the turn of the unit that is on turn. */
export function act(b:Battle,state:State,data:GameData,action:Action,rng=Math.random):BattleEvent[]{
  const u=onTurn(b)
  if(!u) throw Error('战斗已结束')
  const p=u.person,events:BattleEvent[]=[]
  const wound=(by:Unit,to:Unit,amount:number,counter:boolean,guarded:boolean)=>{
    const dealt=Math.min(amount,to.person.life)
    to.person.life-=dealt
    to.person.hurt=Math.min(99,to.person.hurt+Math.floor(dealt/10))
    by.exp+=Math.floor(dealt/5)
    events.push({type:'hit',by:by.id,to:to.id,amount:dealt,counter,guarded})
    if(!alive(to)){
      by.exp+=to.person.level*10
      events.push({type:'down',to:to.id})
    }
  }
  if(action.type==='wait'){
    if(u.waited) throw Error('本回合已经等待过')
    u.waited=true
    b.queue.push(b.queue.shift()!)
    return [{type:'wait',by:u.id}]
  }
  if(action.type==='guard'&&p.inner<RULES.guardCost) throw Error('内力不足')
  if(action.type==='attack'&&p.stamina<RULES.attackStamina) throw Error('体力不足')
  if(action.type==='guard'){
    p.inner-=RULES.guardCost
    events.push({type:'guard',by:u.id})
  }else if(action.type==='rest'){
    if(b.round<RULES.tired){
      p.life=Math.min(p.max_life,p.life+Math.max(8,Math.floor(p.max_life/20)))
      p.inner=Math.min(p.max_inner,p.inner+Math.max(10,Math.floor(p.max_inner/10)))
    }
    p.stamina=Math.min(100,p.stamina+15)
    events.push({type:'rest',by:u.id})
  }else if(action.type==='item'){
    if(!canUseItems(state,u)||!state.bag.has(action.item)) throw Error('没有这件物品')
    const changes=take(state,data,u.who,action.item)
    if(!Object.keys(changes).length) throw Error('现在不需要')
    events.push({type:'item',by:u.id,item:action.item,changes})
  }else for(let n=0;n<(p.double_strike?2:1);n++){
    const m=movesOf(data,u).find(x=>x.slot===action.slot)
    if(!m||!aims(b,u,m).some(t=>same(t,action.target)||m.area===1&&facing(u,t)===facing(u,action.target))){
      if(n) break
      throw Error('打不到那里')
    }
    const cells=area(m,u,action.target)
    if(!same(u,action.target)) u.face=facing(u,action.target)
    p.stamina=Math.max(0,p.stamina-3)
    p.inner-=m.cost
    events.push({type:'attack',by:u.id,move:m,cells})
    const s=data.skills[m.skill],known=p.skills[m.slot]
    for(const to of foesOf(b,u)) if(alive(u)&&cells.some(c=>same(c,to))){
      if(s?.drains){
        const amount=Math.min(to.person.inner,Math.max(0,s.drain[Math.max(1,m.level)-1]+Math.floor(rng()*7)-3))
        to.person.inner-=amount
        p.inner=Math.min(p.max_inner,p.inner+amount)
        u.exp+=amount
        events.push({type:'drain',by:u.id,to:to.id,amount})
      }else{
        const full=blow(b,u,u,to,to,m,rng)
        wound(u,to,to.guard?Math.max(1,Math.floor(full*RULES.guardShare)):full,false,to.guard)
      }
      const venom=(s?.poison??0)*m.level+p.poison_attack
      if(alive(to)&&to.person.anti_poison<90&&venom>to.person.anti_poison){
        const amount=Math.min(99-to.person.poison,Math.floor((s?.poison??0)*m.level/15))
        if(amount>0){
          to.person.poison+=amount
          events.push({type:'poison',to:to.id,amount})
        }
      }
      if(alive(to)&&to.guard&&distance(u,to)===1)
        wound(to,u,blow(b,to,to,u,u,strongest(data,to),rng),true,false)
    }
    if(known) known[1]=Math.min(999,known[1]+1+Math.floor(rng()*2))
    if(!alive(u)||!foesOf(b,u).length) break
  }
  u.guard=action.type==='guard'
  b.queue.shift()
  b.queue=b.queue.filter(id=>alive(b.units[id]))
  if(!b.units.some(o=>alive(o)&&o.side===1)) b.won=true
  else if(!b.units.some(o=>alive(o)&&o.side===0)) b.won=false
  else if(!b.queue.length) events.push(...nextRound(b,rng))
  return events
}

/** Medicine that only refills. Automatic fighters keep rare ones for the player. */
const plain=(add:Record<string,number>)=>Object.keys(add).every(k=>['life','inner','stamina'].includes(k))
function remedy(state:State,data:GameData,field:'life'|'inner'){
  return [...state.bag.keys()].filter(id=>data.items[id].type===3&&data.items[id].add[field]>0&&plain(data.items[id].add))
    .sort((p,q)=>data.items[p].add[field]-data.items[q].add[field])[0]
}
/** What a computer player does: where to walk, then the action. Changes nothing. */
export function choose(b:Battle,state:State,data:GameData):{to:Point,action:Action}{
  const u=onTurn(b)!,p=u.person,foes=foesOf(b,u),spots=reach(b,data,u),middle=()=>.5
  const stay=(action:Action)=>({to:{x:u.x,y:u.y},action})
  if(!u.side&&b.round<RULES.tired){
    const bag=canUseItems(state,u),heal=bag&&p.life<p.max_life*.4?remedy(state,data,'life'):undefined
    if(heal!==undefined) return stay({type:'item',item:heal})
    const risk=foes.filter(f=>distance(f,u)<=stepsOf(f)+Math.max(...movesOf(data,f).map(m=>m.range)))
      .reduce((n,f)=>n+blow(b,f,f,u,{x:f.x+1,y:f.y},strongest(data,f),middle),0)
    // Hitting back is free, so a fighter short of inner force lets close enemies come.
    const spare=p.inner*2<p.max_inner&&foes.some(f=>distance(f,u)===1)
    if(risk>=p.max_life*RULES.fear||spare){
      if(p.inner>=RULES.guardCost) return stay({type:'guard'})
      const tonic=bag?remedy(state,data,'inner'):undefined
      return stay(tonic===undefined?{type:'rest'}:{type:'item',item:tonic})
    }
  }
  let best:{value:number,to:Spot,action:Action}|undefined
  if(p.stamina>=RULES.attackStamina) for(const m of movesOf(data,u)){
    const drains=data.skills[m.skill]?.drains
    for(const to of spots) for(const target of aims(b,u,m,to)){
      const cells=area(m,to,target)
      let value=0
      for(const f of foes) if(cells.some(c=>same(c,f))){
        const hit=drains?Math.min(f.person.inner,data.skills[m.skill].drain[Math.max(1,m.level)-1])/2:Math.min(f.person.life,blow(b,u,to,f,f,m,middle))
        value+=!drains&&hit>=f.person.life?hit*1.5+5:hit
      }
      if(value>0&&(!best||value>best.value||value===best.value&&to.steps<best.to.steps))
        best={value,to,action:{type:'attack',slot:m.slot,target}}
    }
  }
  if(best) return {to:best.to,action:best.action}
  // Nobody in range: follow the shortest way around walls.
  const way=new Map<number,number>(),open=foes.map(f=>({x:f.x,y:f.y,n:0}))
  for(const o of open) way.set(o.y*64+o.x,0)
  for(const o of open) for(const [dx,dy] of steps4){
    const q={x:o.x+dx,y:o.y+dy,n:o.n+1},key=q.y*64+q.x
    if(way.has(key)||solid(data,b.map,q)) continue
    way.set(key,q.n)
    open.push(q)
  }
  const far=(s:Point)=>way.get(s.y*64+s.x)??Infinity
  return {to:spots.reduce((s,t)=>far(t)<far(s)?t:s),action:{type:'rest'}}
}
/** Lets the computer finish the battle. Returns nothing when `max` rounds were not enough. */
export function autoplay(b:Battle,state:State,data:GameData,rng=Math.random,max=300){
  while(b.won===undefined&&b.round<=max){
    const {to,action}=choose(b,state,data)
    move(b,data,onTurn(b)!,to)
    act(b,state,data,action,rng)
  }
  return b.won
}
/** Experience: what each fighter earned, and on victory a share of the prize for those standing. */
export function finish(b:Battle,data:GameData,rng=Math.random):{id:number,exp:number}[]{
  const ours=b.units.filter(u=>!u.side),standing=ours.filter(alive)
  return ours.map(u=>{
    const exp=u.exp+(b.won&&alive(u)?Math.floor(data.wars[b.war].exp/standing.length):0)
    settle(u.person,exp,rng)
    return {id:u.who,exp}
  })
}
