export type Point={x:number,y:number}
export type Slot=Point & {slot:number,block:number,triggers:Record<string,number>,anim:number[]}
export type Instruction={op:number,args:number[]}
export function distance(a:Point,b:Point){
  return Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
}
export function canMove(p:Point,slots:Slot[]){
  return p.x>=2 && p.y>=2 && p.x<=60 && p.y<=60 &&
    !slots.some(s=>s.block===1 && !distance(p,s))
}
export function* run(script:Instruction[],source:Slot,bag:Map<number,number>,slots=[source],hero={fame:0},team:number[]=[],used?:number):Generator<{line?:number,face?:number,morality?:number,invite?:boolean,defeat?:boolean,ask?:boolean,battle?:number},void,boolean|undefined>{
  let skip=0
  for(const {op,args} of script){
    // Script jumps count 16-bit words, including each opcode.
    if(skip>0){
      skip-=1+args.length
      if(skip<0) throw Error('跳转未对齐')
      continue
    }
    const [a,b]=args
    switch(op){
      case 0: break
      case 1: yield {line:a,face:b}; break
      case 3:{
        const slot=b===-2?source:slots.find(s=>s.slot===b)
        if(a!==-2 || !slot) throw Error('未知事件槽')
        if(args[2]!==-2) slot.block=args[2]
        for(const [i,key] of ['空格','物品','路过'].entries()){
          const value=args[4+i]
          if(value===-1) delete slot.triggers[key]
          else if(value!==-2) slot.triggers[key]=value
        }
        slot.anim=slot.anim.map((v,i)=>args[7+i]===-2?v:args[7+i])
        if(args[11]!==-2) slot.x=args[11]
        if(args[12]!==-2) slot.y=args[12]
        break
      }
      case 2: case 32:{
        const n=(bag.get(a)??0)+b
        if(n>0) bag.set(a,n)
        else bag.delete(a)
        break
      }
      case 4: skip=used===a && bag.has(a)?b:args[2]; break
      case 9: skip=(yield {invite:true})?a:b; break
      case 10: if(!team.includes(a)) team.push(a); break
      case 20: skip=team.length>=5?a:b; break
      case 55:{
        const trigger=slots.find(s=>s.slot===a)?.triggers.空格??-1
        skip=trigger===b?args[2]:args[3]
        break
      }
      case 16: skip=team.includes(a)?b:args[2]; break
      // Visits use fixed camera positions and pre-rendered maps.
      case 8: case 17: case 19: case 23: case 25:
      case 14: case 22: case 27: break // Static scene, no cutscene animation yet.
      case 15: yield {defeat:true}; return
      case 37: yield {morality:a}; break
      case 5: skip=(yield {ask:true})?a:b; break
      case 6: skip=(yield {battle:a})?b:args[2]; break
      case 7: return
      case 13: break
      case 56: hero.fame+=a; break
      default: throw Error('未支持的操作码 '+op)
    }
  }
}

export function destination(origin:Point,dx:number,dy:number):Point{
  const clamp=(n:number)=>Math.max(2,Math.min(60,Math.round(n)))
  return {x:clamp(origin.x+dx/36+dy/18),y:clamp(origin.y-dx/36+dy/18)}
}
export const directions=[[1,0],[0,1],[-1,0],[0,-1]]

// Grid steps project to ↘ ↙ ↖ ↗. MMAP stores the groups in ↗ ↘ ↖ ↙ order.
const standingFrames=[2508,2522,2515,2501]
export function walkFrame(direction:number,step:number){
  return standingFrames[direction]+step
}
export function route(start:Point,target:Point,slots:Slot[],radius=canMove(target,slots)?0:1){
  const queue=[start]
  const seen=new Set([start.x*64+start.y])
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
      const key=next.x*64+next.y
      if(seen.has(key)||!canMove(next,slots)) return
      seen.add(key)
      queue.push(next)
      parent.set(next,[p,index])
    })
  }
  return []
}

// The label and the painted container share a click target in map pixels.
export function chestAt(point:Point,slots:Slot[],project:(p:Point)=>Point){
  let hit:Slot|undefined
  let best=Infinity
  for(const slot of slots){
    if(slot.slot<2 || slot.slot>4 || slot.x<0) continue
    const base=project(slot)
    const dx=Math.abs(point.x-base.x),dy=base.y-point.y
    if(dx>20 || dy< -4 || dy>38) continue
    const score=dx*dx+(dy-20)**2
    if(score<best){best=score;hit=slot}
  }
  return hit
}
