import {directions} from '../core/nav'
import {canStand,gateAt,worldRoute} from '../core/worldmap'
import type {State} from '../core/state'
import type {GameData,Point} from '../core/types'
import type {WorldAssets} from './worldassets'
import {cellAt,labelAt} from './worldview'

const STEP_MS=45
/** Far enough for any cell on screen. */
const REACH=60
type Host={
  canvas:HTMLCanvasElement,data:GameData
  state:()=>State,assets:()=>WorldAssets|undefined
  /** Input is refused while a script, a dialog or a download is active. */
  blocked:()=>boolean
  onStep:()=>void
  /** The player came to rest. `note` explains a walk that did not happen. */
  onStop:(note?:string)=>void
  onGate:(scene:number)=>void
}
/** Walking on the main map: taps, held keys and held buttons share one timer. */
export function worldMode({canvas,data,state,assets,blocked,onStep,onStop,onGate}:Host){
  let timer:number|undefined
  const mode={
    step:0,
    goal:undefined as Point|undefined,
    halt(){
      clearTimeout(timer)
      timer=undefined
      mode.goal=undefined
      mode.step=0
    },
    /** Walks while `next` supplies directions. */
    follow(next:()=>number|undefined){
      mode.halt()
      const tick=()=>{
        const index=next()
        if(index===undefined){mode.halt();onStop();return}
        if(!advance(index)) return
        timer=window.setTimeout(tick,STEP_MS)
      }
      tick()
    },
    hold(index:number){
      if(!blocked()&&assets()) mode.follow(()=>index)
    },
    release(){
      if(timer===undefined) return
      mode.halt()
      onStop()
    },
    tap(e:MouseEvent){
      const world=assets(),here=state().world
      if(blocked()||!world||!here) return
      const cell=cellAt(canvas,state(),e.clientX,e.clientY)
      const gate=labelAt(canvas,state(),data,e.clientX,e.clientY)??houseAt(cell,world)
      const to=gate===undefined?cell:data.scenes[gate].gates[0]
      const path=worldRoute(world.map,data,here,to,REACH)
      if(!path.length){
        mode.halt()
        onStop(Math.abs(to.x-here.x)+Math.abs(to.y-here.y)>1?'走不到那里':undefined)
        return
      }
      mode.follow(()=>path.shift())
      if(timer!==undefined) mode.goal=to
    }
  }
  /** Gates are small, so the building cells around one count as well. */
  function houseAt(cell:Point,world:WorldAssets){
    const exact=gateAt(data,cell)
    if(exact!==undefined||canStand(world.map,cell)) return exact
    for(const [dx,dy] of directions){
      const found=gateAt(data,{x:cell.x+dx,y:cell.y+dy})
      if(found!==undefined) return found
    }
  }
  /** False when the walk ended: at a gate, or against something solid. */
  function advance(index:number){
    const current=state(),world=assets()!
    current.direction=index
    const [dx,dy]=directions[index]
    const p={x:current.world!.x+dx,y:current.world!.y+dy}
    const gate=gateAt(data,p)
    if(gate!==undefined||!canStand(world.map,p)){
      mode.halt()
      onStop()
      if(gate!==undefined) onGate(gate)
      return false
    }
    current.world=p
    mode.step=mode.step%6+1
    onStep()
    return true
  }
  return mode
}
