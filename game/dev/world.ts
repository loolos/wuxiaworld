import data from 'virtual:game-data'
import {type State} from '../core/state'
import {newGame} from '../content/story'
import {loadAll} from '../ui/assets'
import {loadWorld} from '../ui/worldassets'
import {cellAt,drawWorld} from '../ui/worldview'

const params=new URLSearchParams(location.search)
const number=(key:string,fallback:number)=>{
  const value=Number(params.get(key))
  return Number.isFinite(value)?value:fallback
}
const state:State=newGame()
state.world={x:number('x',84),y:number('y',93)}
state.player={...state.world}
state.direction=number('dir',3)
const step=number('step',0)
const targetParam=params.get('target')
const target=targetParam===null||targetParam===''||!Number.isFinite(Number(targetParam))?undefined:Number(targetParam)
const canvas=document.querySelector<HTMLCanvasElement>('canvas')!
let goal:State['player']|undefined
const assets=await loadWorld()
await loadAll(Object.keys(data.walkers).map(id=>'sprites/MMAP/'+id+'.png'))
const draw=()=>drawWorld(canvas,{state,data,assets,step,goal,target})
draw()
canvas.addEventListener('click',event=>{
  goal=cellAt(canvas,state,event.clientX,event.clientY)
  document.title=`大地图预览 · ${goal.x}, ${goal.y}`
  draw()
})
addEventListener('resize',draw)
