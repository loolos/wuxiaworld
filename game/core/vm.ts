import {fromScript} from './nav.ts'
import {bounded,give,join,leave,person,slotsOf,type State} from './state.ts'
import {tileAt} from './world.ts'
import type {GameData,Slot,Trigger} from './types'

/** What a script asks the interface to do. Battles and questions resume with next(true|false). */
export type Command=
  |{type:'say',line:number,face:number}
  |{type:'ask',about:'battle'|'join'|'rest'}
  |{type:'battle',war:number}
  |{type:'morality',delta:number}
  |{type:'note',text:string}
  |{type:'defeat'}
  |{type:'missing',op:number}
export type Script=Generator<Command,void,boolean|undefined>
export type Context={
  state:State,data:GameData,scene:number,slot:number
  /** Item the player is using on the slot. */
  used?:number
  /** Opcodes that the current content replaces with rules of its own. */
  skip?:ReadonlySet<number>
  rng?:()=>number
}
/** Presentation only: clearing, fades, camera moves, sprite animation, music. No state is lost. */
export const cosmetic=new Set([0,8,13,14,24,25,27,44,66,67])
/** Need systems that do not exist yet: maze, tournament, ending, travelling shop. */
export const missing=new Set([57,58,62,64,65])
const keys:Trigger[]=['空格','物品','路过']
const MONEY=174

export function* run(ctx:Context,event:number):Script{
  const {state,data,used}=ctx
  const rng=ctx.rng??Math.random
  const sceneOf=(n:number)=>n===-2?ctx.scene:n
  const slotOf=(scene:number,slot:number):Slot=>{
    const found=slotsOf(state,data,sceneOf(scene))[slot===-2?ctx.slot:slot]
    if(!found) throw Error('未知事件槽 '+scene+'/'+slot)
    return found
  }
  const has=(item:number)=>state.bag.has(item)
  const who=(id:number)=>person(state,data,id)
  const script=data.events[event]
  if(!script) throw Error('未知事件 '+event)
  let skip=0
  for(const [op,...args] of script){
    // Script jumps count 16-bit words, including each opcode.
    if(skip>0){
      skip-=1+args.length
      if(skip<0) throw Error('跳转未对齐 '+event)
      continue
    }
    if(cosmetic.has(op)||ctx.skip?.has(op)) continue
    const [a,b,c,d,e]=args
    switch(op){
      case 1: yield {type:'say',line:a,face:b}; break
      case 2: case 32: give(state,a,b); break
      case 3:{
        const slot=slotOf(a,b)
        if(args[2]!==-2) slot.block=args[2]
        keys.forEach((key,i)=>{
          const value=args[4+i]
          if(value===-2) return
          if(value>0) slot.triggers[key]=value
          else delete slot.triggers[key]
        })
        slot.anim=slot.anim.map((v,i)=>args[7+i]===-2?v:args[7+i])
        if(args[11]!==-2) slot.x=args[11]
        if(args[12]!==-2) slot.y=args[12]
        break
      }
      case 4: skip=used===a&&has(a)?b:c; break
      case 5: skip=(yield {type:'ask',about:'battle'})?a:b; break
      case 6: skip=(yield {type:'battle',war:a})?b:c; break
      case 7: return
      case 9: skip=(yield {type:'ask',about:'join'})?a:b; break
      case 10: join(state,data,a); break
      case 11: skip=(yield {type:'ask',about:'rest'})?a:b; break
      case 12: rest(state,data); break
      case 15: yield {type:'defeat'}; return
      case 16: skip=a===0||state.team.includes(a)?b:c; break
      case 17: (state.tiles[sceneOf(a)]??={})[b+','+c+','+d]=e; break
      case 18: case 43: skip=has(a)?b:c; break
      case 19: state.player={x:a,y:b}; break
      case 20: skip=state.team.length>=5?a:b; break
      case 21: leave(state,a); break
      case 22: for(const id of [0,...state.team]) who(id).inner=0; break
      case 23: who(a).poison_use=b; break
      case 26:{
        const slot=slotOf(a,b)
        keys.forEach((key,i)=>{
          const old=slot.triggers[key]
          if(old!==undefined) slot.triggers[key]=old+args[2+i]
        })
        break
      }
      case 28: skip=who(a).morality>=b&&who(a).morality<=c?d:e; break
      case 29: skip=who(a).attack>=b&&who(a).attack<=c?d:e; break
      case 30: state.player={x:c,y:d}; break
      case 31: skip=(state.bag.get(MONEY)??0)>=a?b:c; break
      case 33: learn(who(a).skills,b); break
      case 34: who(a).aptitude=bounded(who(a).aptitude,b,100); break
      case 35:{
        const skills=who(a).skills
        if(b>=0&&b<skills.length) skills[b]=[c,d]
        else if(skills.length<10) skills.push([c,d])
        break
      }
      case 36: skip=who(0).sex===a?b:c; break
      case 37: who(0).morality=bounded(who(0).morality,a,100); yield {type:'morality',delta:a}; break
      case 38:{
        const scene=sceneOf(a)
        for(let y=0;y<64;y++) for(let x=0;x<64;x++)
          if(tileAt(state,data,scene,b,x,y)===c) (state.tiles[scene]??={})[b+','+x+','+y]=d
        break
      }
      case 39: if(!state.opened.includes(a)) state.opened.push(a); break
      case 40: state.direction=fromScript[a]??state.direction; break
      case 41:{
        const items=who(a).items,held=items.find(i=>i[0]===b)
        if(held) held[1]+=c
        else items.push([b,c])
        who(a).items=items.filter(i=>i[1]>0)
        break
      }
      case 42: skip=state.team.some(id=>who(id).sex===1)?a:b; break
      case 45: who(a).lightness=bounded(who(a).lightness,b,100); break
      case 46:{
        const p=who(a)
        p.max_inner=bounded(p.max_inner,b,999)
        p.inner=p.max_inner
        break
      }
      case 47: who(a).attack=bounded(who(a).attack,b,100); break
      case 48:{
        const p=who(a)
        p.max_life=bounded(p.max_life,b,999)
        p.life=p.max_life
        break
      }
      case 49: who(a).inner_nature=b; break
      case 50: skip=args.slice(0,5).every(has)?args[5]:args[6]; break
      case 51: yield {type:'say',line:2547+Math.floor(rng()*18),face:114}; break
      case 52: yield {type:'note',text:'当前品德 '+who(0).morality}; break
      case 53: yield {type:'note',text:'当前声望 '+who(0).fame}; break
      // Opens the world. 75 and 80 stay for opcode 39, but anything already open stays open.
      case 54: state.opened=[...new Set([...state.opened,...data.scenes.map((_,i)=>i).filter(i=>i!==75&&i!==80)])]; break
      case 55: skip=(slotOf(-2,a).triggers.空格??-1)===b?c:d; break
      case 56: who(0).fame+=a; break
      case 59: for(const id of [...state.team]) leave(state,id); break
      case 60: skip=slotOf(a,b).anim.slice(0,3).includes(c)?d:e; break
      case 61: skip=slotsOf(state,data,83).slice(11,25).every(s=>s.anim[0]===4664)?a:b; break
      case 63: who(a).sex=b; break
      default:
        if(!missing.has(op)) throw Error('未支持的操作码 '+op)
        yield {type:'missing',op}
    }
  }
}
export function learn(skills:[number,number][],id:number){
  const known=skills.find(s=>s[0]===id)
  if(known) known[1]=Math.min(900,known[1]+100)
  else if(skills.length<10) skills.push([id,0])
}
export function rest(state:State,data:GameData){
  for(const id of [0,...state.team]){
    const p=person(state,data,id)
    p.life=p.max_life
    p.inner=p.max_inner
    p.stamina=100
    p.hurt=0
    p.poison=0
  }
}
