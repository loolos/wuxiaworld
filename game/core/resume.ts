import {deserialize,serialize} from './save.ts'
import {checkpoint,type State} from './state.ts'
import type {GameData} from './types'
import type {Command,Script} from './vm'

/** Lets a running script survive a page reload. Generators cannot be stored, so the
 *  answers given so far are replayed from the state that the script started with. */
export type Trail={before:string,event:number,slot:number,used?:number,visit?:number,answers:(boolean|null)[]}
export const resumeKey='wuxiaworld.resume.v1'

export function pack(trail:Trail,state:State,data:GameData,command:Command,won:boolean){
  return JSON.stringify({trail,now:serialize(state,data),command,won})
}
/** Returns nothing when the new version no longer reaches the same line. The caller then
 *  keeps the ordinary save, which dates from just before the script. */
export function unpack(text:string,data:GameData,open:(state:State,trail:Trail)=>Script){
  const {trail,now,command,won}=JSON.parse(text) as {trail:Trail,now:string,command:Command,won:boolean}
  const state=deserialize(trail.before,data),current=deserialize(now,data)
  if(!state||!current||!trail.answers.length) return
  const undo=checkpoint(state)
  const script=open(state,trail)
  let result:IteratorResult<Command,void>|undefined
  for(const answer of trail.answers){
    result=script.next(answer??undefined)
    if(result.done) return
  }
  if(JSON.stringify(result!.value)!==JSON.stringify(command)) return
  // The script keeps its reference to this object. Battles changed more than answers can replay.
  // JSON.stringify omits undefined, so clear these first or the old values survive the merge.
  state.world=undefined
  state.door=undefined
  Object.assign(state,current)
  return {state,script,trail,undo,won,command}
}
