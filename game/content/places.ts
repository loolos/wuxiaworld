import type {State} from '../core/state.ts'
import type {GameData} from '../core/types'
import {person} from '../core/state.ts'
import {free,HU,ready,talked,target,visits} from './story.ts'
import {views} from './scenes.ts'

export type Entry=
  | {kind:'scene',scene:number} // walk into the scene
  | {kind:'visit'}              // trigger visits[state.chapter]
  | {kind:'closed',text:string} // show a hint instead

/** What happens when the player walks into a scene now. First match wins. */
export function enter(state:State,data:GameData,scene:number):Entry{
  if(scene===0) return {kind:'scene',scene}
  // The visit check comes before the Yan Ji entry: the first visit happens there.
  if(state.team.includes(HU)&&visits[state.chapter]?.scene===scene&&ready(state.chapter,state.bag)) return {kind:'visit'}
  if(scene===50&&talked(state,data)&&!state.team.includes(HU)&&state.chapter<visits.length) return {kind:'scene',scene}
  if(scene===5&&state.team.includes(HU)&&state.chapter===visits.length) return {kind:'scene',scene}
  if(scene===64&&free(state)) return {kind:'scene',scene}
  if(state.opened.includes(scene)){
    if(!(scene in views)) return {kind:'closed',text:'此处尚未开放'}
    if((scene===2||scene===38)&&![0,...state.team].some(id=>person(state,data,id).lightness>=70))
      return {kind:'closed',text:'山势险峻，要有人轻功达到 70 才能上去'}
    return {kind:'scene',scene}
  }
  if(![5,24,49,50].includes(scene)) return {kind:'closed',text:'此处尚未开放'}
  const visit=visits[state.chapter]
  if(target(state,data)===scene&&visit?.item&&!state.bag.has(visit.item)) return {kind:'closed',text:'还缺'+data.items[visit.item].name}
  const goal=target(state,data)
  if(goal!==undefined) return {kind:'closed',text:'此刻应前往'+data.scenes[goal].name}
  return {kind:'closed',text:'此处暂时无事'}
}
/** Scenes the minimap shows: the first story's, the goal, and any that are open or visited. */
export function mapped(state:State,data:GameData,goal?:number):number[]{
  return Object.keys(views).map(Number).filter(id=>data.scenes[id].gates.length>0&&
    ([0,5,24,49,50].includes(id)||id===goal||state.visited.includes(id)||state.opened.includes(id)))
}
