// Preview of one playable scene: /dev/scene.html?id=5&x=17&y=47&dir=3
// Tap to move the player there and read the cell, its grid values and slot in the title.
import data from 'virtual:game-data'
import {newGame} from '../content/story'
import {destination} from '../core/nav'
import {slotsOf} from '../core/state'
import {canMove,tileAt} from '../core/world'
import {loadAll,loadGrids,scenePath} from '../ui/assets'
import {draw} from '../ui/render'

const params=new URLSearchParams(location.search)
const number=(key:string,fallback:number)=>{
  const value=Number(params.get(key)||NaN)
  return Number.isFinite(value)?value:fallback
}
Object.assign(data,await loadGrids())
const state=newGame(),canvas=document.querySelector('canvas')!
state.scene=number('id',0)
const {entry}=data.scenes[state.scene]
state.player={x:number('x',entry.x),y:number('y',entry.y)}
state.direction=number('dir',3)
await loadAll([scenePath(state.scene),...Object.keys(data.walkers).map(id=>'sprites/MMAP/'+id+'.png')])
const frame=()=>draw(canvas,{state,data,step:0})
frame()
setInterval(frame,120)
document.title='ready'
canvas.onclick=e=>{
  const scale=canvas.width/canvas.clientWidth
  const p=destination(state.player,e.clientX*scale-Math.floor(canvas.width/2),e.clientY*scale-Math.floor(canvas.height/2)+8.5)
  state.player=p
  const slot=slotsOf(state,data).find(s=>s.x===p.x&&s.y===p.y)
  document.title=p.x+','+p.y+(canMove(state,data,p)?' 可走':' 阻挡')+' 层'+[0,1,2].map(l=>tileAt(state,data,state.scene,l,p.x,p.y)).join('/')+(slot?' 槽'+slot.slot:'')
}
