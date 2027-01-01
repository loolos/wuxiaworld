import {slotsOf,type State} from './state.ts'
import type {GameData,Point,Slot,Trigger} from './types'

export const distance=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
/** Picid of a cell. Script edits win over the original grid. */
export function tileAt(state:State,data:GameData,scene:number,layer:number,x:number,y:number):number{
  return state.tiles[scene]?.[layer+','+x+','+y]??data.grids[((scene*6+layer)*64+y)*64+x]
}
/** Ground tiles that nobody can walk on, as in the original program. */
const water=(tile:number)=>tile>=179&&tile<=181||tile===261||tile===511||tile>=662&&tile<=665||tile===674
export function isFloor(state:State,data:GameData,p:Point,scene=state.scene){
  if(p.x<2||p.y<2||p.x>60||p.y>60) return false
  // Cells without a ground picture are dark floor: one cave can only be crossed over them.
  return !water(tileAt(state,data,scene,0,p.x,p.y)>>1) && tileAt(state,data,scene,1,p.x,p.y)<=0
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
