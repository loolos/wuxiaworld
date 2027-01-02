// Rules that belong to this playable demo rather than to the engine.
import {settle} from '../core/battle.ts'
import {run,type Script} from '../core/vm.ts'
import {newState,person,slotsOf,type State} from '../core/state.ts'
import type {GameData,Point} from '../core/types'
import {blades} from './books.ts'

export const HERO=0,HU=1
export const start:{scene:number,player:Point}={scene:0,player:{x:24,y:20}}
/** The poisoned tea (op 22) would empty the hero before a fixed one-on-one fight. */
export const skipped:ReadonlySet<number>=new Set([22])
/** Visits use a fixed camera, so scripts must not move the player on the map. */
const skippedInVisit:ReadonlySet<number>=new Set([...skipped,19,30,40])

/** Story scenes reached by the travel button. Each runs one script on the shared world. */
export type Visit={event:number,label:string,scene:number,x:number,y:number,slot:number,item?:number,reward:string,fighter?:number}
export const visits:Visit[]=[
  {event:28,label:'追查阎基',scene:50,x:21,y:19,slot:1,reward:'获得七心海棠'},
  {event:30,label:'驰援苗家',scene:24,x:35,y:31,slot:0,reward:'前往药王庄求解药'},
  {event:39,label:'药王庄求医',scene:49,x:29,y:22,slot:2,reward:''},
  {event:41,label:'交七心海棠',scene:49,x:29,y:22,slot:2,item:158,reward:'获得苗人凤眼毒解药'},
  {event:32,label:'为苗大侠治眼',scene:24,x:18,y:24,slot:8,item:137,reward:'交付解药'},
  {event:33,label:'胡苗决战',scene:24,x:18,y:24,slot:8,reward:'获得冷月宝刀与《飛狐外傳》'}
]
export function ready(index:number,bag:Map<number,number>){
  const visit=visits[index]
  return !!visit && (!visit.item||bag.has(visit.item))
}
export function openVisit(state:State,data:GameData,index=state.chapter):Script{
  const {scene,slot,item,event}=visits[index]
  // Walking out of the yard used to move Miao Renfeng indoors. Visits never walk out.
  if(event===32&&slotsOf(state,data,scene)[slot].anim[0]<=0) Array.from(run({state,data,scene,slot:9},35))
  return run({state,data,scene,slot,used:item,skip:skippedInVisit},event)
}
/** Condenses training between visits until the full cultivation system exists. */
export function finishVisit(state:State,data:GameData){
  const last=visits[state.chapter++]
  if(last.event===33) return
  const hu=person(state,data,HU)
  settle(hu,1200,()=>.5)
  if(state.chapter===5){
    const known=hu.skills.find(s=>s[0]===67)
    if(known) known[1]=900
    else hu.skills.push([67,900])
  }
}
/** Applies visits that an older save had already finished. */
export function replayVisits(state:State,data:GameData,chapter:number){
  while(state.chapter<Math.min(chapter,visits.length)){
    const script=openVisit(state,data)
    for(let n=script.next();!n.done;) n=script.next(true)
    finishVisit(state,data)
  }
}

/** Hu Fei has told his story, so there is somewhere to go. */
export const talked=(state:State,data:GameData)=>state.team.includes(HU)||slotsOf(state,data,0)[0].triggers.空格!==1
/** The second book is in hand, or the world has been opened (the ending takes the book away). */
export function free(state:State){return state.bag.has(145)||state.opened.length>0}
/** Current target scene. Undefined when there is no target. */
export function target(state:State,data:GameData):number|undefined{
  // Once the world is open the 鴛鴦刀 chain is the only fixed goal.
  if(state.opened.length) return blades(state,data)
  // Hu Fei has gone home after the story: go fetch him, unless the last book is in hand.
  if(!state.team.includes(HU)&&state.chapter>=visits.length)
    return state.bag.has(145)?(state.opened.length?undefined:64):0
  if(!state.team.includes(HU)){
    const talk=slotsOf(state,data,0)[0].triggers.空格
    if(talk===1||talk===11||state.bag.has(133)) return 0
    return 50
  }
  if(state.chapter<visits.length) return visits[state.chapter].scene
  return state.bag.has(145)?(state.opened.length?undefined:64):5
}
export type Trip={label:string,scene:number,at:Point}
/** Places the player can walk to right now. A world map can replace this list later. */
export function trips(state:State,data:GameData):Trip[]{
  const home={label:'回胡斐居',scene:0,at:start.player}
  if(state.world){
    // On the main map the scene no longer pins the player to home.
    if(target(state,data)===0) return [home]
  }else if(state.scene!==0) return [home]
  if(free(state)){
    // Once the second book is in hand, Hu Fei's company no longer gates travel.
    const goal=target(state,data)
    if(goal!==undefined) return [{label:'去'+data.scenes[goal].name,scene:goal,at:data.scenes[goal].entry}]
    return [{label:'重游雪山山洞',scene:5,at:{x:17,y:47}}]
  }
  if(!state.team.includes(HU))
    return state.chapter>=visits.length?[]:talked(state,data)?[{label:'去阎基居',scene:50,at:{x:20,y:19}}]:[]
  if(state.chapter<visits.length) return []
  return [{label:state.bag.has(145)?'重游雪山山洞':'探雪山山洞',scene:5,at:{x:17,y:47}}]
}
/** The travel button skips the walk from the gate, so the ambush has to start on arrival. */
export function arrival(state:State,data:GameData):{event:number,slot:number}|undefined{
  if(state.scene===50 && slotsOf(state,data)[0].triggers.路过===20) return {event:20,slot:0}
}
export function hint(state:State,data:GameData):{title:string,text:string}{
  const {bag,scene,chapter,player}=state
  if(scene===50&&chapter<visits.length) return {title:bag.has(133)?'已得刀谱 · 回胡斐居交还':'靠近刀谱（20, 18）',text:bag.has(133)?'从院门（43, 34）离开，或点上方按钮':''}
  if(state.opened.length){
    const goal=target(state,data)
    // In scene 5 only a target of 5 itself uses the blades hint.
    if(goal!==undefined&&(scene!==5||goal===5)){
      const count=[144,145,146,147,148,149,150,151,152,153,154,155,156,157].filter(id=>bag.has(id)).length
      const title='寻找鴛鴦刀 · 已得 '+count+' 本天书'
      if(goal===59) return {title,text:scene===59?'木箱在（14, 32）':'鴛刀据说在田伯光居'}
      if(goal===5) return {title,text:scene===5?'密室第三只宝箱（19, 14）':'鴦刀在雪山山洞的密室'}
      if(goal===79) return {title,text:scene!==79?'带两把刀去北方的山洞':state.tiles[79]?.['1,23,39']===0?'内洞宝箱（21, 12）':'石门未开：刀孔在（25, 39）和（22, 39）'}
    }
  }
  if(scene===5){
    if(bag.has(145)) return {title:'已得《雪山飛狐》',text:'密室中还有四只宝箱，取完可回胡斐居'}
    const slots=slotsOf(state,data)
    if(slots[8].triggers.物品===undefined) return {title:'石门已开',text:'进入密室，查看书册（17, 14）'}
    return slots[6].triggers.路过!==undefined
      ?{title:'探索雪山山洞',text:'东面大厅西侧的石壁似有暗道（33, 17）'}
      :{title:'寻找石壁上的刀形凹洞',text:'沿雪怪身后向西，凹洞在（20, 21）'}
  }
  if(state.opened.length) return {title:'已得 '+[144,145,146,147,148,149,150,151,152,153,154,155,156,157].filter(id=>bag.has(id)).length+' 本天书',text:''}
  if(bag.has(145)) return scene===64?{title:'与南賢交谈',text:''}:{title:'已得《飛狐外傳》《雪山飛狐》',text:'去南賢居打听其余天书的下落'}
  if(state.team.includes(HU)){
    if(chapter===visits.length) return {title:'已得《飛狐外傳》与冷月宝刀',text:'胡斐身上的闖王軍刀，或与雪山山洞有关'}
    return {title:'胡斐同行 · '+visits[chapter].label,text:chapter===5?'胡家刀法十级 · 由胡斐出战':'点击此处继续 · 胡斐 '+person(state,data,HU).level+' 级'}
  }
  if(chapter>=visits.length) return {title:'胡斐在家中等候',text:''}
  return {title:'靠近胡斐　'+(player.x>24?'↖':player.x<24?'↘':'')+(player.y>19?'↗':player.y<19?'↙':''),text:''}
}
export const useText:Record<number,string>={133:'交还两页刀法',135:'将闖王軍刀嵌入石壁',187:'将鴛刀插入刀孔',188:'将鴦刀插入刀孔'}
export const newGame=()=>newState(start)
