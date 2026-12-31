import {slotsOf,type State} from './state.ts'
import type {GameData,Point,Slot,Trigger} from './types'

export const distance=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
/** Script edits to the building layer override the extracted floor grid. */
export function isFloor(state:State,data:GameData,p:Point,scene=state.scene){
  if(p.x<2||p.y<2||p.x>60||p.y>60) return false
  const tile=state.tiles[scene]?.['1,'+p.x+','+p.y]
  if(tile!==undefined) return tile<=0
  const grid=data.walk[scene]
  return !grid||grid[p.y][p.x]==='.'
}
export function canMove(state:State,data:GameData,p:Point){
  return isFloor(state,data,p) && !slotsOf(state,data).some(s=>s.block===1 && s.x===p.x && s.y===p.y)
}
export const isExit=(state:State,data:GameData,p:Point)=>data.scenes[state.scene].exits.some(e=>e.x===p.x&&e.y===p.y)
export function slotAt(state:State,data:GameData,p:Point,trigger:Trigger):Slot|undefined{
  return slotsOf(state,data).find(s=>s.x===p.x && s.y===p.y && s.triggers[trigger]!==undefined)
}
/** The nearest slot within one step that reacts to talking or to an item. */
export function nearby(state:State,data:GameData):Slot|undefined{
  return slotsOf(state,data).filter(s=>s.x>=0 && distance(state.player,s)<=1 && (s.triggers.空格??s.triggers.物品)!==undefined)
    .sort((a,b)=>distance(state.player,a)-distance(state.player,b))[0]
}
