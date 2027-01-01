import atlases from 'virtual:game-atlases'
import {image,scenePath} from './assets'
import {views} from '../content/scenes'
import {walkFrame} from '../core/nav'
import {picture,SCENE_BELOW,SCENE_SIZE} from '../core/scene'
import {slotsOf,type State} from '../core/state'
import {tileAt} from '../core/world'
import {visibleRows} from '../core/worldmap'
import type {GameData,Point,Slot} from '../core/types'

export const project=({x,y}:Point)=>({x:18*(x-y),y:9*(x+y)})
export type Frame={state:State,data:GameData,step:number,goal?:Point,visit?:{scene:number,x:number,y:number}}

/** Draws one frame from the tile grids. Reads the state and never changes it. */
export function draw(canvas:HTMLCanvasElement,{state,data,step,goal,visit}:Frame){
  const ctx=canvas.getContext('2d')!
  const scene=visit?.scene??state.scene
  const art=image(scenePath(scene))
  if(!art) return
  const {tiles,index}=atlases[scene]
  const focus=visit??state.player
  const center=project(focus)
  const zoom=Math.min(1.75,Math.max(1.1,Math.min(canvas.clientWidth,canvas.clientHeight)/275))
  canvas.width=Math.round(canvas.clientWidth/zoom)
  canvas.height=Math.round(canvas.clientHeight/zoom)
  ctx.imageSmoothingEnabled=false
  ctx.translate(Math.floor(canvas.width/2)-center.x,Math.floor(canvas.height/2)-center.y)

  const at=(layer:number,p:Point)=>tileAt(state,data,scene,layer,p.x,p.y)
  const put=(picid:number,p:Point,raise:number)=>{
    if(picid<=0) return
    let id=picid>>1
    // A few animation frames are empty in the original files. Hold the frame before.
    while(index[id]===undefined && picid>>1<id+3) id--
    const tile=tiles[index[id]]
    if(!tile) return
    const [sx,sy,w,h,xoff,yoff]=tile,{x,y}=project(p)
    ctx.drawImage(art,sx,sy,w,h,x-xoff,y-yoff-raise,w,h)
  }
  const diamond=(p:Point,fill:string,stroke:string)=>{
    const {x,y}=project(p)
    ctx.beginPath()
    ctx.moveTo(x-17,y-8)
    ctx.lineTo(x,y-16)
    ctx.lineTo(x+17,y-8)
    ctx.lineTo(x,y)
    ctx.closePath()
    ctx.fillStyle=fill
    ctx.fill()
    ctx.strokeStyle=stroke
    ctx.stroke()
  }
  const drawPlayer=()=>{
    const {x,y}=project(state.player)
    const id=walkFrame(state.direction,step)
    const [xoff,yoff]=data.walkers[id]
    ctx.drawImage(image('sprites/MMAP/'+id+'.png')!,x-xoff,y-yoff-at(4,state.player))
  }

  const slots=slotsOf(state,data,scene)
  const standing=new Map<number,Slot>()
  for(const slot of slots) if(slot.x>0&&slot.anim[0]>0) standing.set(slot.y*SCENE_SIZE+slot.x,slot)
  const rows=[...visibleRows(focus,canvas,SCENE_SIZE,SCENE_BELOW)]
  for(const {row} of rows) for(const p of row) put(at(0,p),p,0)
  if(!visit){
    if(goal) diamond(goal,'#ffcb5070','#88421a')
    for(const exit of data.scenes[scene].exits) diamond(exit,'#5fd0c355','#5fd0c3')
  }
  const now=performance.now()
  for(const {row} of rows) for(const p of row){
    const raise=at(4,p)
    put(at(1,p),p,raise)
    const slot=standing.get(p.y*SCENE_SIZE+p.x)
    if(slot) put(picture(slot,now),p,raise)
    if(!visit && p.x===state.player.x && p.y===state.player.y) drawPlayer()
    put(at(2,p),p,at(5,p))
  }
  if(visit) return
  // Walls and trees may cover the player completely, so a faint copy stays on top.
  ctx.globalAlpha=.45
  drawPlayer()
  ctx.globalAlpha=1

  const labels=Object.entries(views[scene].labels).flatMap(([id,text])=>{
    const slot=slots[+id]
    const done=slot.triggers.空格===undefined&&slot.triggers.物品===undefined
    // Once taken and gone from view, there is nothing left to name.
    return slot.x<0||done&&slot.anim[0]<=0?[]:[{x:slot.x,y:slot.y,tall:!!views[scene].people?.includes(+id),text:text[done?1:0]}]
  })
  const gate=data.scenes[scene].exits
  if(gate.length) labels.push({...gate[gate.length>>1],tall:false,text:'出口'})
  ctx.textAlign='center'
  ctx.font='11px serif'
  for(const label of labels){
    const {x,y}=project(label)
    const top=y-(label.tall?76:33)
    ctx.fillStyle='#213131'
    ctx.fillRect(x-19,top,38,15)
    ctx.fillStyle='#ffdfa1'
    ctx.fillText(label.text,x,top+11)
  }
}
