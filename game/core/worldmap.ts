import {route} from './nav.ts'
import type {GameData,Point} from './types.ts'

export const SIZE=480

/**
 * Cell -> pixel in a minimap image. The source preview is drawn in a
 * 17280x8533 space: x = 8640 + 18*(x-y), y = 9*(x+y). Checked against the
 * buildings at 胡斐居 (85,93) and 药王庄 (323,317); no constant needed fixing.
 */
export function minimapPoint(p:Point,view:{width:number,height:number}):Point{
  return {x:(8640+18*(p.x-p.y))/17280*view.width,y:9*(p.x+p.y)/8533*view.height}
}

/** Pixel offset from the canvas centre -> cell. center is the player's cell. */
export function cellFrom(center:Point,dx:number,dy:number):Point{
  const v=dy+8.5
  return {x:center.x+Math.round(dx/36+v/18),y:center.y+Math.round(v/18-dx/36)}
}

/** Cells that may touch the screen, by v=x+y ascending, x ascending within a row. */
export function* visibleRows(center:Point,view:{width:number,height:number},size=SIZE,below=19):IterableIterator<{v:number,row:Point[]}>{
  const u0=Math.floor(-view.width/36)-6,u1=Math.ceil(view.width/36)+6
  const v0=Math.floor(-view.height/18)-1,v1=Math.ceil(view.height/18)+below
  const baseU=center.x-center.y,baseV=center.x+center.y
  for(let dv=v0;dv<=v1;dv++){
    const row:Point[]=[]
    for(let du=u0;du<=u1;du++){
      if((du+dv)%2!==0) continue
      const u=baseU+du,v=baseV+dv
      const x=(u+v)/2,y=(v-u)/2
      if(x>=0&&x<size&&y>=0&&y<size) row.push({x,y})
    }
    if(row.length) yield {v:baseV+dv,row}
  }
}
const CELLS=SIZE*SIZE
const PLANE=CELLS*2
/** Decompressed map.dat: earth, surface, building (u16 LE each) then flags (u8). */
const RAW_BYTES=PLANE*3+CELLS
const MIN=10,MAX=SIZE-10
const DOORSTEP_OFFSETS=[[0,1],[1,0],[-1,0],[0,-1]] as const

export type WorldMap={earth:Uint16Array,surface:Uint16Array,building:Uint16Array,flags:Uint8Array}

/** Parse decompressed map.dat. Throws unless the length is exactly 1612800. */
export function parseWorld(raw:ArrayBuffer):WorldMap{
  if(raw.byteLength!==RAW_BYTES) throw new Error(`map.dat must decompress to ${RAW_BYTES} bytes, got ${raw.byteLength}`)
  const view=new DataView(raw)
  const plane=(offset:number)=>{
    const out=new Uint16Array(CELLS)
    for(let i=0;i<CELLS;i++) out[i]=view.getUint16(offset+i*2,true)
    return out
  }
  return {
    earth:plane(0),
    surface:plane(PLANE),
    building:plane(PLANE*2),
    flags:new Uint8Array(raw.slice(PLANE*3,RAW_BYTES)),
  }
}

const inside=(p:Point)=>p.x>=0&&p.x<SIZE&&p.y>=0&&p.y<SIZE
const flagAt=(map:WorldMap,p:Point)=>inside(p)?map.flags[p.y*SIZE+p.x]:0

export function isWater(map:WorldMap,p:Point):boolean{
  return (flagAt(map,p)&2)!==0
}

/** Inside 10–470 and not blocked. Water counts as standable. */
export function canStand(map:WorldMap,p:Point):boolean{
  return p.x>=MIN&&p.x<=MAX&&p.y>=MIN&&p.y<=MAX&&(flagAt(map,p)&1)===0
}

const gateIndex=new WeakMap<GameData,Map<number,number>>()
/** Scene number for the gate at p, if any. Cached per GameData. */
export function gateAt(data:GameData,p:Point):number|undefined{
  const cached=gateIndex.get(data)
  if(cached) return cached.get(p.y*SIZE+p.x)
  const index=new Map<number,number>()
  data.scenes.forEach((scene,sceneId)=>{
    for(const gate of scene.gates) if(!index.has(gate.y*SIZE+gate.x)) index.set(gate.y*SIZE+gate.x,sceneId)
  })
  gateIndex.set(data,index)
  return index.get(p.y*SIZE+p.x)
}

/**
 * Where the player stands when leaving a scene: the first neighbour of
 * entry1, then entry2, that is standable and not water; failing that,
 * the first standable neighbour. Undefined when the scene has no gates.
 */
export function doorstep(map:WorldMap,data:GameData,scene:number):Point|undefined{
  const gates=data.scenes[scene]?.gates??[]
  for(const gate of gates){
    for(const [dx,dy] of DOORSTEP_OFFSETS){
      const next={x:gate.x+dx,y:gate.y+dy}
      if(canStand(map,next)&&!isWater(map,next)) return next
    }
  }
  for(const gate of gates){
    for(const [dx,dy] of DOORSTEP_OFFSETS){
      const next={x:gate.x+dx,y:gate.y+dy}
      if(canStand(map,next)) return next
    }
  }
  return undefined
}

/**
 * Walk to the target as direction indexes. When the target is a gate,
 * landing on any gate of the same scene counts as arrival; gates of
 * other scenes are never crossed.
 */
export function worldRoute(map:WorldMap,data:GameData,from:Point,to:Point,limit=Infinity):number[]{
  const targetScene=gateAt(data,to)
  if(targetScene===undefined){
    const free=(p:Point)=>gateAt(data,p)===undefined&&canStand(map,p)
    return route(from,to,free,free(to)?0:1,limit)
  }
  // Only the target scene's gates are standable; every other gate blocks.
  const free=(p:Point)=>{
    const scene=gateAt(data,p)
    return scene===undefined?canStand(map,p):scene===targetScene
  }
  const gates=data.scenes[targetScene].gates
  if(gates.some(g=>g.x===from.x&&g.y===from.y)) return []
  let best:number[]|undefined
  for(const gate of gates){
    const path=route(from,gate,free,0,limit)
    if(path.length>0&&(!best||path.length<best.length)) best=path
  }
  return best??[]
}
