import {distance} from './world.ts'
import type {Point} from './types'

/** Grid steps project to ↘ ↙ ↖ ↗. */
export const directions=[[1,0],[0,1],[-1,0],[0,-1]]
/** Script directions follow the sprite sheets: ↗ ↘ ↖ ↙. */
export const fromScript=[3,0,2,1]
const standingFrames=[2508,2522,2515,2501]
export const walkFrame=(direction:number,step:number)=>standingFrames[direction]+step

export function destination(origin:Point,dx:number,dy:number):Point{
  const clamp=(n:number)=>Math.max(2,Math.min(60,Math.round(n)))
  return {x:clamp(origin.x+dx/36+dy/18),y:clamp(origin.y-dx/36+dy/18)}
}
/** Shortest walk to within `radius` of the target, as direction indexes. Cells farther than `limit` from the start are skipped. */
export function route(start:Point,target:Point,free:(p:Point)=>boolean,radius=free(target)?0:1,limit=Infinity){
  const queue=[start]
  // 1000 keeps the key unique for coordinates up to 999, unlike the old 64 for the 480-wide main map.
  const seen=new Set([start.x*1000+start.y])
  const parent=new Map<Point,[Point,number]>()
  for(const p of queue){
    if(distance(p,target)<=radius){
      const path:number[]=[]
      let current=p
      while(current!==start){
        const [prev,index]=parent.get(current)!
        path.push(index)
        current=prev
      }
      return path.reverse()
    }
    directions.forEach(([dx,dy],index)=>{
      const next={x:p.x+dx,y:p.y+dy}
      if(distance(start,next)>limit) return
      const key=next.x*1000+next.y
      if(seen.has(key)||!free(next)) return
      seen.add(key)
      queue.push(next)
      parent.set(next,[p,index])
    })
  }
  return []
}
/** A label and the painted object under it share a click target in map pixels. */
export function targetAt<T extends Point>(point:Point,slots:T[],project:(p:Point)=>Point){
  let hit:T|undefined
  let best=Infinity
  for(const slot of slots){
    const base=project(slot)
    const dx=Math.abs(point.x-base.x),dy=base.y-point.y
    if(dx>20||dy< -4||dy>38) continue
    const score=dx*dx+(dy-20)**2
    if(score<best){best=score;hit=slot}
  }
  return hit
}
