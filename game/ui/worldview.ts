import {image} from './assets'
import {cellFrom,isWater,visibleRows} from '../core/worldmap'
import {walkFrame} from '../core/nav'
import {type State} from '../core/state'
import type {GameData,Point} from '../core/types'
import type {WorldAssets} from './worldassets'

export type WorldFrame={state:State,data:GameData,assets:WorldAssets,step:number,goal?:Point,target?:number}

/** Draws one main-map frame. Reads the state and never changes it. */
export function drawWorld(canvas:HTMLCanvasElement,{state,data,assets,step,goal,target}:WorldFrame){
  const center=state.world
  if(!center) return
  const ctx=canvas.getContext('2d')!
  const zoom=Math.min(1.75,Math.max(1.1,Math.min(canvas.clientWidth,canvas.clientHeight)/275))
  canvas.width=Math.round(canvas.clientWidth/zoom)
  canvas.height=Math.round(canvas.clientHeight/zoom)
  ctx.imageSmoothingEnabled=false
  const cx=Math.floor(canvas.width/2),cy=Math.floor(canvas.height/2)
  const anchor=(p:Point)=>({x:cx+18*(p.x-center.x-(p.y-center.y)),y:cy+9*((p.x-center.x)+(p.y-center.y))})
  const drawTile=(tile:number,p:Point)=>{
    if(!tile) return
    const [sx,sy,w,h,xoff,yoff]=assets.tiles[tile-1]
    const a=anchor(p)
    ctx.drawImage(assets.atlas,sx,sy,w,h,a.x-xoff,a.y-yoff,w,h)
  }
  const rows=[...visibleRows(center,{width:canvas.width,height:canvas.height})]
  for(const {row} of rows) for(const p of row){
    const i=p.y*480+p.x
    drawTile(assets.map.earth[i],p)
    drawTile(assets.map.surface[i],p)
  }
  if(goal){
    const {x,y}=anchor(goal)
    ctx.beginPath()
    ctx.moveTo(x-17,y-8)
    ctx.lineTo(x,y-16)
    ctx.lineTo(x+17,y-8)
    ctx.lineTo(x,y)
    ctx.closePath()
    ctx.fillStyle='#ffcb5070'
    ctx.fill()
    ctx.strokeStyle='#88421a'
    ctx.stroke()
  }
  const drawPlayer=()=>{
    const a={x:cx,y:cy}
    if(isWater(assets.map,center)){
      const tile=assets.boat+[1,3,2,0][state.direction]*4+step%4
      const [sx,sy,w,h,xoff,yoff]=assets.tiles[tile]
      ctx.drawImage(assets.atlas,sx,sy,w,h,a.x-xoff,a.y-yoff,w,h)
    }else{
      const id=walkFrame(state.direction,step)
      const [xoff,yoff]=data.walkers[id]
      const art=image('sprites/MMAP/'+id+'.png')
      if(art) ctx.drawImage(art,a.x-xoff,a.y-yoff)
    }
  }
  let drawn=false
  for(const {v,row} of rows){
    for(const p of row) drawTile(assets.map.building[p.y*480+p.x],p)
    if(v===center.x+center.y){drawPlayer();drawn=true}
  }
  if(!drawn) drawPlayer()
  // A second, translucent pass so the player stays visible behind a mountain.
  ctx.globalAlpha=0.45
  drawPlayer()
  ctx.globalAlpha=1
  ctx.font='12px serif'
  ctx.textAlign='center'
  data.scenes.forEach((scene,id)=>{
    const gate=scene.gates[0]
    if(!gate) return
    const {x,y}=anchor(gate)
    const w=ctx.measureText(scene.name).width+10
    if(x-w/2>=canvas.width||x+w/2<=0||y-76>=canvas.height||y-76+17<=0) return
    ctx.fillStyle='#152527e0'
    ctx.fillRect(x-w/2,y-76,w,17)
    ctx.fillStyle=id===target?'#5fd0c3':'#ffdfa1'
    ctx.fillText(scene.name,x,y-63)
  })
}
export function cellAt(canvas:HTMLCanvasElement,state:State,clientX:number,clientY:number):Point{
  const rect=canvas.getBoundingClientRect()
  const dx=(clientX-rect.left)*(canvas.width/rect.width)-Math.floor(canvas.width/2)
  const dy=(clientY-rect.top)*(canvas.height/rect.height)-Math.floor(canvas.height/2)
  return cellFrom(state.world??state.player,dx,dy)
}
