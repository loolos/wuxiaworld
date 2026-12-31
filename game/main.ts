import {Duel,type Fighter} from './battle'
import {challenge,fight} from './duel'
import {destination,directions,route,canMove,distance,run,type Point,type Slot,type Instruction} from './engine'

declare const GAME:{
  people:Fighter[]
  wars:{id:number,exp:number,enemy_1:number}[]
  npc:string
  frames:Record<string,{url:string,xoff:number,yoff:number}>
  events:Record<number,Instruction[]>
  yan:Slot[]
  scene:{slots:Slot[]}
  talk:string[]
  items:string[]
}
const canvas=document.querySelector('canvas')!
const ctx=canvas.getContext('2d')!
const action=document.querySelector('#action')!
const face=document.querySelector('img')!
const title=document.querySelector('strong')!
const output=document.querySelector('output')!
const frames=new Map<string,HTMLImageElement>()
async function load(id:string,url:string){
  const image=new Image()
  image.src=url
  await image.decode()
  frames.set(id,image)
}
const hero=GAME.people[0]
const rest=document.querySelector<HTMLButtonElement>('#rest')!
const travel=document.querySelector<HTMLButtonElement>('#travel')!
const invite=document.querySelector<HTMLDialogElement>('#invite')!
const home=GAME.scene.slots
const team:number[]=[]
let slots=home
const away=()=>slots!==home
const ambush=()=>GAME.yan[0].triggers.路过===20
function script(id:number,slot:Slot,used?:number){
  return run(GAME.events[id],slot,bag,slots,hero,team,used)
}
const bag=new Map<number,number>()
const player={x:24,y:20}
let direction=3,step=0,moralityChange=0
let event:ReturnType<typeof run>|undefined
const project=({x,y}:Point)=>({x:1008+18*(x-y),y:9*(x+y)+13})
function nearby(){
  return slots.find(s=>s.triggers.空格!==undefined && distance(player,s)<=1)
}
function draw(){
  const center=project(player)
  const zoom=Math.min(1.75,Math.max(1.1,Math.min(canvas.clientWidth,canvas.clientHeight)/275))
  canvas.width=Math.round(canvas.clientWidth/zoom)
  canvas.height=Math.round(canvas.clientHeight/zoom)
  ctx.translate(Math.floor(canvas.width/2)-center.x,Math.floor(canvas.height/2)-center.y)
  ctx.drawImage(frames.get(away()?'yan':'map')!,0,0)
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
  const actors:(Slot|Point)[]=[...slots,player]
  actors.sort((a,b)=>a.x+a.y-b.x-b.y)
  for(const actor of actors){
    const {x,y}=project(actor)
    const id=String(2501+7*direction+step)
    if('slot' in actor){
      // The stitched scene already includes Hu Fei and the two chests.
      if(away()?actor.slot===0 || actor.x<0:actor.slot===1) continue
      const isHu=actor.slot===0
      const top=y-(isHu?76:33)
      ctx.fillStyle='#213131'
      ctx.fillRect(x-19,top,38,15)
      ctx.fillStyle='#ffdfa1'
      ctx.textAlign='center'
      ctx.font='11px serif'
      ctx.fillText(isHu?(team.length?'同行':GAME.npc):actor.triggers.空格===undefined?'已取':away()&&actor.slot===2?'刀谱':'木箱',x,top+11)
      continue
    }
    const {xoff,yoff}=GAME.frames[id]
    ctx.drawImage(frames.get(id)!,x-xoff,y-yoff)
  }
  document.querySelector('#pos')!.textContent=player.x+' · '+player.y
  document.querySelector('#place')!.textContent=away()?'阎基居':'胡斐居'
  canvas.setAttribute('aria-label',away()?'阎基居地图':'胡斐居雪地地图')
  document.querySelector('#bag')!.textContent=(team.length?'同行 · 胡斐　':'')+[...bag].map(([i,n])=>GAME.items[i]+' × '+n).join('　')
}
const saveKey='wuxiaworld.hufei.v1'
function save(){
  if(event) return
  try{
    localStorage.setItem(saveKey,JSON.stringify({player,slots:home,yan:GAME.yan,away:away(),team,hero,bag:[...bag],moralityChange}))
  }catch{rest.title='本地存储不可用，进度仅在此页面保留'}
}
function restore(){
  try{
    const data=JSON.parse(localStorage.getItem(saveKey)??'null')
    if(!data || !Array.isArray(data.slots) || data.slots.length!==slots.length ||
      !Number.isInteger(data.player.x)||!Number.isInteger(data.player.y)||!canMove(data.player,data.away?data.yan:data.slots)) return
    const savedBag=new Map<number,number>(data.bag)
    for(const [id,n] of savedBag) bag.set(id,n)
    Object.assign(player,data.player)
    Object.assign(hero,data.hero)
    slots.splice(0,slots.length,...data.slots)
    if(data.yan?.length===GAME.yan.length){
      GAME.yan.splice(0,GAME.yan.length,...data.yan)
      if(data.away) slots=GAME.yan
    }
    if(data.team?.includes(1)) team.push(1)
    moralityChange=data.moralityChange
  }catch{rest.title='未能读取存档'}
}
function restart(){
  if(!confirm('清除当前进度并重新开始？')) return
  try{localStorage.removeItem(saveKey)}catch{}
  location.reload()
}
function promptUser(){
  save()
  travel.hidden=home[0].triggers.空格===1
  travel.textContent=away()?'回胡斐居':'去阎基居'
  travel.disabled=!!team.length
  rest.textContent=!away() && [3,4].includes(slots[0].triggers.空格)?'再访':'歇息'
  face.hidden=true
  output.textContent=''
  const target=nearby()
  if(away()){
    title.textContent=target?(target.slot===2?'取两页刀法':'打开木箱'):
      bag.has(133)?'已得刀谱 · 回胡斐居交还':'靠近刀谱（20, 18）'
    return
  }
  if(target?.slot===0 && bag.has(133)){
    title.textContent='交还两页刀法'
    return
  }
  if(team.length && !target){
    title.textContent='胡斐已入队 · 刀谱归还'
    return
  }
  title.textContent=target ? (target.slot===0?'与'+GAME.npc+'交谈':'打开木箱') :
    '靠近'+GAME.npc+'　'+(player.x>24?'↖':player.x<24?'↘':'')+(player.y>19?'↗':player.y<19?'↙':'')
}
let goal:Point|undefined
let timer:number
function stopWalking(){
  clearTimeout(timer)
  goal=undefined
}
function walkTo(e:MouseEvent){
  if(event) return
  stopWalking()
  const rect=canvas.getBoundingClientRect()
  const dx=(e.clientX-rect.left)*canvas.width/rect.width-Math.floor(canvas.width/2)
  const dy=(e.clientY-rect.top)*canvas.height/rect.height-Math.floor(canvas.height/2)
  goal=destination(player,dx,dy)
  const path=route(player,goal,slots)
  function advance(){
    const index=path.shift()
    if(!path.length) goal=undefined
    if(index===undefined){draw();return}
    move(index)
    if(goal && !event) timer=window.setTimeout(advance,110)
  }
  advance()
}
function interact(answer?:boolean){
  if(goal){stopWalking();draw()}
  if(!event){
    const target=nearby()
    if(!target) return
    const give=!away() && target.slot===0 && bag.has(133)
    event=give?script(target.triggers.物品,target,133):script(target.triggers.空格,target)
  }
  const result=event.next(answer)
  draw()
  if(result.done){
    event=undefined
    promptUser()
    return
  }
  action.scrollTop=0
  const msg=result.value
  face.hidden=true
  if(msg.line!==undefined){
    face.src=GAME.frames['face'+msg.face].url
    face.hidden=false
    title.textContent=msg.face?GAME.people[msg.face].name:'我'
    output.textContent=GAME.talk[msg.line]
  }else if(msg.defeat){
    event=undefined
    slots=home
    Object.assign(player,{x:24,y:20})
    hero.life=hero.max_life
    hero.inner=hero.max_inner
    draw()
    promptUser()
    output.textContent='败退胡斐居，休整后可再战。'
  }else if(msg.invite){
    invite.returnValue='no'
    invite.onclose=()=>interact(invite.returnValue==='yes')
    invite.showModal()
  }else if(msg.morality!==undefined){
    moralityChange+=msg.morality
    title.textContent=msg.morality<0?'已收入行囊':team.length?'胡斐已入队':'刀谱已归还'
    output.textContent='本场景道德变化 '+moralityChange
  }else if(msg.ask){
    challenge(hero,GAME.people[1],frames,interact)
  }else if(msg.battle!==undefined){
    const war=GAME.wars.find(w=>w.id===msg.battle)!
    const duel=new Duel(hero,{...GAME.people[war.enemy_1]},war.exp,bag.get(11)??0)
    fight(duel,frames,won=>{
      if(duel.herbs) bag.set(11,duel.herbs)
      else bag.delete(11)
      if(!won && away()){
        // Restore the ambush trigger for a retry instead of ending the save.
        GAME.yan[0].triggers.路过=20
      }
      interact(won)
    })
  }
}
const keys=['d','s','a','w']
const arrows=['arrowright','arrowdown','arrowleft','arrowup']
let idle:number
function move(index:number){
  if(event) return
  direction=index
  const [dx,dy]=directions[index]
  const p={x:player.x+dx,y:player.y+dy}
  if(canMove(p,slots)){
    Object.assign(player,p)
    step=step%6+1
    const slot=slots.find(s=>s.triggers.路过!==undefined&&!distance(s,p))
    if(slot) event=run(GAME.events[slot.triggers.路过],slot,bag,slots,hero)
  }
  clearTimeout(idle)
  idle=window.setTimeout(()=>{step=0;draw()},130)
  if(event) interact()
  else {draw();promptUser()}
}
async function start(){
  title.textContent='正在载入雪山…'
  await Promise.all([load('yan',new URL('../maps/scenes/scene_050.png',import.meta.url).href),load('map',new URL('../maps/scenes/scene_000.png',import.meta.url).href),
    ...Object.entries(GAME.frames).map(([id,f])=>load(id,f.url))])
  restore()
  draw()
  promptUser()
  new ResizeObserver(draw).observe(canvas)
  canvas.addEventListener('click',walkTo)
  action.addEventListener('click',()=>interact())
  document.querySelector('#restart')!.addEventListener('click',restart)
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach(button=>{
    button.onclick=()=>{stopWalking();move(keys.indexOf(button.dataset.key!))}
  })
  travel.onclick=()=>{
    if(event) return
    stopWalking()
    slots=away()?home:GAME.yan
    Object.assign(player,away()?{x:20,y:19}:{x:24,y:20})
    draw()
    if(away() && ambush()){
      event=script(20,slots[0])
      interact()
    }else promptUser()
  }
  rest.onclick=()=>{
    if(event) return
    stopWalking()
    if(rest.textContent==='再访'){
      const exit=slots[1]
      event=run(GAME.events[exit.triggers.路过],exit,bag,slots,hero)
      Object.assign(player,{x:24,y:20})
      interact()
    }
    hero.life=hero.max_life
    hero.inner=hero.max_inner
    hero.stamina=100
    save()
    draw()
    title.textContent='气力充沛 · '+hero.level+' 级'
    output.textContent='生命 '+hero.life+'　内力 '+hero.inner+'　经验 '+hero.exp+'　声望 '+hero.fame
  }
  window.onkeydown=e=>{
    if(document.querySelector('dialog[open]')) return
    if(e.ctrlKey||e.altKey||e.metaKey) return
    const key=e.key.toLowerCase()
    const index=Math.max(keys.indexOf(key),arrows.indexOf(key))
    if(key==='r') restart()
    if(index>=0){e.preventDefault();stopWalking();move(index)}
    if(key===' '){e.preventDefault();if(!e.repeat) interact()}
  }
}
start().catch(e=>{title.textContent='载入失败，请刷新重试';console.error(e)})
