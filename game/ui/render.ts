import {image,scenePath} from './assets'
import {views} from '../content/scenes'
import {walkFrame} from '../core/nav'
import {slotsOf,type State} from '../core/state'
import type {GameData,Point} from '../core/types'

export const projector=(scene:number)=>({x,y}:Point)=>({x:views[scene].origin.x+18*(x-y),y:views[scene].origin.y+9*(x+y)})
export type Frame={state:State,data:GameData,step:number,goal?:Point,visit?:{scene:number,x:number,y:number}}

/** Draws one frame. Reads the state and never changes it. */
export function draw(canvas:HTMLCanvasElement,{state,data,step,goal,visit}:Frame){
  const ctx=canvas.getContext('2d')!
  const scene=visit?.scene??state.scene
  const map=image(scenePath(scene))
  if(!map) return
  const project=projector(scene)
  const center=project(visit??state.player)
  const zoom=Math.min(1.75,Math.max(1.1,Math.min(canvas.clientWidth,canvas.clientHeight)/275))
  canvas.width=Math.round(canvas.clientWidth/zoom)
  canvas.height=Math.round(canvas.clientHeight/zoom)
  ctx.translate(Math.floor(canvas.width/2)-center.x,Math.floor(canvas.height/2)-center.y)
  ctx.drawImage(map,0,0)
  const slots=slotsOf(state,data,scene)
  for(const patch of views[scene].patches??[]){
    const art=image(patch.file)
    if(art && patch.when(slots)) ctx.drawImage(art,patch.x,patch.y)
  }
  if(visit) return
  if(goal){
    const {x,y}=project(goal)
    ctx.beginPath()
    ctx.moveTo(x-17,y)
    ctx.lineTo(x,y-8)
    ctx.lineTo(x+17,y)
    ctx.lineTo(x,y+8)
    ctx.closePath()
    ctx.fillStyle='#ffcb5070'
    ctx.fill()
    ctx.strokeStyle='#88421a'
    ctx.stroke()
  }
  for(const exit of data.scenes[scene].exits){
    const {x,y}=project(exit)
    ctx.beginPath()
    ctx.moveTo(x-17,y-8)
    ctx.lineTo(x,y-16)
    ctx.lineTo(x+17,y-8)
    ctx.lineTo(x,y)
    ctx.closePath()
    ctx.fillStyle='#5fd0c355'
    ctx.fill()
    ctx.strokeStyle='#5fd0c3'
    ctx.stroke()
  }
  const labels=Object.entries(views[scene].labels).flatMap(([id,text])=>{
    const slot=slots[+id]
    return slot.x<0?[]:[{x:slot.x,y:slot.y,tall:+id===0&&scene===0,text:text[slot.triggers.空格===undefined&&slot.triggers.物品===undefined?1:0]}]
  })
  const gate=data.scenes[scene].exits
  if(gate.length) labels.push({...gate[gate.length>>1],tall:false,text:'出口'})
  const drawPlayer=()=>{
    const {x,y}=project(state.player)
    const id=walkFrame(state.direction,step)
    const [xoff,yoff]=data.walkers[id]
    ctx.drawImage(image('sprites/MMAP/'+id+'.png')!,x-xoff,y-yoff)
  }
  const depth=(p:Point)=>p.x+p.y
  let drawn=false
  for(const label of labels.sort((a,b)=>depth(a)-depth(b))){
    if(!drawn && depth(label)>=depth(state.player)){drawPlayer();drawn=true}
    const {x,y}=project(label)
    const top=y-(label.tall?76:33)
    ctx.fillStyle='#213131'
    ctx.fillRect(x-19,top,38,15)
    ctx.fillStyle='#ffdfa1'
    ctx.textAlign='center'
    ctx.font='11px serif'
    ctx.fillText(label.text,x,top+11)
  }
  if(!drawn) drawPlayer()
}
