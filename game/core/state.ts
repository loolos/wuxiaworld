import type {GameData,Person,Point,Slot} from './types'

/** Everything that a save contains. Only modules in core/ and content/ write to it. */
export type State={
  version:2
  scene:number
  player:Point
  direction:number
  /** Number of finished story visits, see content/story.ts. */
  chapter:number
  team:number[]
  bag:Map<number,number>
  /** People that differ from the data table. The hero is person 0. */
  people:Record<number,Person>
  /** Scenes touched so far, each with all 200 event slots. */
  slots:Record<number,Slot[]>
  /** Layer edits made by scripts: scene -> "layer,x,y" -> tile. */
  tiles:Record<number,Record<string,number>>
  opened:number[]
  /** 在大地图上时为当前坐标，在场景里时为 undefined。 */
  world?:Point
  /** 走出当前场景后回到的大地图坐标。没有时用门前格。 */
  door?:Point
  /** 去过的场景，用于传送。 */
  visited:number[]
}
export const SLOTS=200
export function newState(start:{scene:number,player:Point}):State{
  return {version:2,scene:start.scene,player:{...start.player},direction:3,chapter:0,team:[],bag:new Map(),people:{},slots:{},tiles:{},opened:[],visited:[start.scene]}
}
/** Record a scene as visited, without duplicates. */
export function visit(state:State,scene:number){
  if(!state.visited.includes(scene)) state.visited.push(scene)
}
export function person(state:State,data:GameData,id:number):Person{
  return state.people[id]??=structuredClone(data.people[id])
}
/** Adds within 0..max. Levels may lift a value past max, and a gain must not pull it back down. */
export const bounded=(now:number,delta:number,max:number)=>
  Math.max(0,delta>0?Math.max(now,Math.min(max,now+delta)):now+delta)
export function give(state:State,item:number,count:number){
  const n=(state.bag.get(item)??0)+count
  if(n>0) state.bag.set(item,n)
  else{
    state.bag.delete(item)
    // Scripts take items away too; nobody may keep using one that is gone.
    for(const p of Object.values(state.people))
      for(const slot of ['weapon','armor','train_item'] as const) if(p[slot]===item) p[slot]=-1
  }
}
/** Leave the team and clear the three equipment slots; other state is kept. */
export function leave(state:State,id:number){
  state.team=state.team.filter(t=>t!==id)
  const p=state.people[id]
  if(p) for(const slot of ['weapon','armor','train_item'] as const) p[slot]=-1
}
/** New members hand over what they carry, as in the original game. */
export function join(state:State,data:GameData,id:number){
  if(id===0||state.team.includes(id)) return
  state.team.push(id)
  const p=person(state,data,id)
  for(const [item,count] of p.items) give(state,item,count)
  p.items=[]
}
/** The table leaves out slots without a place. Scripts may still address them. */
export function initialSlots(data:GameData,scene:number):Slot[]{
  const known=new Map(data.scenes[scene]?.slots.map(s=>[s.slot,s]))
  return Array.from({length:SLOTS},(_,slot)=>structuredClone(known.get(slot))??
    {slot,x:-1,y:-1,block:0,triggers:{},anim:[-1,-1,-1,0]})
}
export function slotsOf(state:State,data:GameData,scene=state.scene):Slot[]{
  return state.slots[scene]??=initialSlots(data,scene)
}
/** Scripts edit the scene before a fight. A defeat calls the returned function to undo that. */
export function checkpoint(state:State){
  const slots=structuredClone(state.slots),tiles=structuredClone(state.tiles)
  return ()=>{state.slots=slots;state.tiles=tiles}
}
