// Moves between scenes and the main map. Pure state changes, so tests can run them.
import {visit as markVisited,type State} from '../core/state.ts'
import {doorstep,type WorldMap} from '../core/worldmap.ts'
import type {GameData,Point} from '../core/types'
import {start,type Trip} from './story.ts'

/** Leaves the current scene. Returns to the cell the player came from, or to the doorstep. */
export function stepOut(state:State,data:GameData,map:WorldMap){
  const at=state.door??doorstep(map,data,state.scene)
  if(!at) throw Error('场景没有大地图入口 '+state.scene)
  state.world={...at}
  state.door=undefined
  // The scene position waits inside, away from the exit cell.
  state.player={...data.scenes[state.scene].entry}
}
/** Walks through a gate and remembers where the player stood. */
export function stepIn(state:State,data:GameData,scene:number){
  state.door=state.world&&{...state.world}
  state.world=undefined
  state.scene=scene
  state.player={...data.scenes[scene].entry}
  markVisited(state,scene)
}
/** Teleports to a visited scene's doorstep. Only moves position: no story, no entering. */
export function warpTo(state:State,data:GameData,map:WorldMap,scene:number):boolean{
  const at=doorstep(map,data,scene)
  if(!at) return false
  state.world={...at}
  state.door=undefined
  return true
}
/** The travel button. Leaving later puts the player at the doorstep of the new scene. */
export function travelTo(state:State,trip:Trip){
  state.world=undefined
  state.door=undefined
  state.scene=trip.scene
  state.player={...trip.at}
  markVisited(state,trip.scene)
}
export const goHome=(state:State)=>travelTo(state,{label:'',scene:start.scene,at:start.player})
/** Keeps a playable position when the main map cannot be shown. */
export function shelter(state:State,data:GameData){
  state.door=state.world
  state.world=undefined
  state.player={...data.scenes[state.scene].entry}
}
const arrows='→↘↓↙←↖↑↗'
/** Direction on screen. The map is drawn isometrically, so grid axes run diagonally. */
export function bearing(from:Point,to:Point){
  const dx=to.x-from.x,dy=to.y-from.y
  if(!dx&&!dy) return ''
  const turn=Math.atan2((dx+dy)/2,dx-dy)/(Math.PI/4)
  return arrows[(Math.round(turn)+8)%8]
}
