import minimapUrl from '../content/world/minimap.webp?url'
import {minimapPoint} from '../core/worldmap'
import type {State} from '../core/state'
import type {GameData,Point} from '../core/types'

/** The only scenes with a main-map presence. Others are not open yet. */
const OPEN=[0,5,24,49,50]
type Host={
  state:State,data:GameData,goal?:number
  /** Dialogue and battle allow looking, not teleporting. */
  canTeleport:boolean
  onTeleport:(scene:number)=>void
  onClose:()=>void
}
let dialog:HTMLDialogElement|undefined
let viewport:HTMLElement,sheet:HTMLElement,list:HTMLElement
let ox=0,oy=0
const viewSize=()=>({width:1200,height:593})

function build(){
  dialog=document.createElement('dialog')
  dialog.id='minimap'
  dialog.innerHTML='<div class="mm-head"><b>大地图</b><button class="mm-close" type="button">关闭</button></div>'+
    '<div class="mm-viewport"><div class="mm-sheet"><img alt="大地图底图" width="1200" height="593"></div></div>'+
    '<div class="mm-list"></div>'
  dialog.querySelector<HTMLImageElement>('img')!.src=minimapUrl
  viewport=dialog.querySelector<HTMLElement>('.mm-viewport')!
  sheet=dialog.querySelector<HTMLElement>('.mm-sheet')!
  list=dialog.querySelector<HTMLElement>('.mm-list')!
  dialog.querySelector<HTMLButtonElement>('.mm-close')!.onclick=()=>dialog!.close()
  let drag:{x:number,y:number,ox:number,oy:number,moved:boolean}|undefined
  // Capturing at once would take the click away from the marks.
  let dragged=false
  viewport.addEventListener('pointerdown',e=>{
    drag={x:e.clientX,y:e.clientY,ox,oy,moved:false}
    dragged=false
  })
  viewport.addEventListener('pointermove',e=>{
    if(!drag) return
    if(!drag.moved){
      if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8) return
      drag.moved=dragged=true
      viewport.setPointerCapture(e.pointerId)
    }
    ox=drag.ox+e.clientX-drag.x
    oy=drag.oy+e.clientY-drag.y
    clamp()
  })
  const end=()=>{drag=undefined}
  viewport.addEventListener('pointerup',end)
  viewport.addEventListener('pointercancel',end)
  // A drag that starts on a mark must not teleport.
  viewport.addEventListener('click',e=>{if(dragged){dragged=false;e.stopPropagation()}},true)
  document.body.append(dialog)
}
function clamp(){
  const {width,height}=viewSize()
  const vw=viewport.clientWidth,vh=viewport.clientHeight
  ox=width<=vw?(vw-width)/2:Math.min(0,Math.max(vw-width,ox))
  oy=height<=vh?(vh-height)/2:Math.min(0,Math.max(vh-height,oy))
  sheet.style.transform=`translate(${ox}px,${oy}px)`
}
function marker(p:Point,kind:string,label:string,action?:()=>void){
  const {x,y}=minimapPoint(p,viewSize())
  const el=document.createElement('button')
  el.type='button'
  el.className='mm-mark '+kind
  el.style.left=(x-22)+'px'
  el.style.top=(y-22)+'px'
  el.title=label
  el.innerHTML='<span class="mm-dot"></span><span class="mm-name"></span>'
  el.querySelector('.mm-name')!.textContent=label
  if(action){el.onclick=action}else{el.disabled=true}
  return el
}
/** Opens the minimap, centred on the player, and returns once it is shown. */
export function openMinimap({state,data,goal,canTeleport,onTeleport,onClose}:Host){
  if(!dialog) build()
  dialog!.addEventListener('close',onClose,{once:true})
  const playerCell=state.world??data.scenes[state.scene].gates[0]??state.player
  sheet.replaceChildren(dialog!.querySelector<HTMLImageElement>('img')!)
  const places=OPEN.filter(id=>data.scenes[id]?.gates.length)
  for(const id of places){
    const gate=data.scenes[id].gates[0]
    const visited=state.visited.includes(id)
    const kind=id===goal?'goal':visited?'visited':'open'
    const go=()=>{dialog!.close();onTeleport(id)}
    sheet.append(marker(gate,kind,data.scenes[id].name,visited&&canTeleport?go:undefined))
  }
  const here=marker(playerCell,'here','你现在的位置')
  here.style.pointerEvents='none'
  sheet.append(here)
  const visited=places.filter(id=>state.visited.includes(id))
  list.replaceChildren()
  const head=document.createElement('b')
  head.textContent='去过的地点'
  list.append(head)
  if(!visited.length){
    const empty=document.createElement('span')
    empty.textContent='还没有去过其他地方'
    list.append(empty)
  }
  for(const id of visited){
    const el=document.createElement('button')
    el.type='button'
    el.disabled=!canTeleport
    el.textContent=data.scenes[id].name
    el.onclick=()=>{dialog!.close();onTeleport(id)}
    list.append(el)
  }
  dialog!.showModal()
  const point=minimapPoint(playerCell,viewSize())
  ox=viewport.clientWidth/2-point.x
  oy=viewport.clientHeight/2-point.y
  clamp()
}
