import {visits,visitSlots,ready,recover} from './story'
import {Duel,settle,type Fighter} from './battle'
import {challenge,fight} from './duel'
import {chestAt,walkFrame,destination,directions,route,canMove,distance,run,type Point,type Slot,type Instruction} from './engine'

declare const GAME:{
  locations:Record<string,Slot[]>
  blade:{attack_10:number,inner_cost:number}
  people:Fighter[]
  wars:{id:number,exp:number,enemy_1:number,enemy_2:number,enemy_3:number,enemy_4:number}[]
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
let chapter=0
let visit:typeof visits[number]|undefined
let victory=false
const hu={...GAME.people[1]}
function startVisit(){
  if(!ready(chapter,bag)) return
  visit=visits[chapter]
  victory=false
  const local=visitSlots(GAME.locations[visit.map])
  event=run(GAME.events[visit.id],local[visit.slot],bag,local,hero,team,visit.item)
  interact()
}
function finishVisit(){
  if(!visit) return
  if(visit.id!==33 || victory){
    chapter++
    if(visit.id!==33){
      // Condense training between visits until the full cultivation system exists.
      settle(hu,1200,()=>.5)
      if(chapter===5){
        hu.power=GAME.blade.attack_10
        hu.cost=GAME.blade.inner_cost*5
      }
    }
  }
  visit=undefined
  draw()
}
let event:ReturnType<typeof run>|undefined
const project=({x,y}:Point)=>({x:(away()?963:1008)+18*(x-y),y:9*(x+y)+(away()?-10:13)})
function nearby(){
  return slots.find(s=>s.triggers.空格!==undefined && distance(player,s)<=1)
}
function draw(){
  const center=project(visit??player)
  const zoom=Math.min(1.75,Math.max(1.1,Math.min(canvas.clientWidth,canvas.clientHeight)/275))
  canvas.width=Math.round(canvas.clientWidth/zoom)
  canvas.height=Math.round(canvas.clientHeight/zoom)
  ctx.translate(Math.floor(canvas.width/2)-center.x,Math.floor(canvas.height/2)-center.y)
  ctx.drawImage(frames.get(visit?.map??(away()?'yan':'map'))!,0,0)
  if(visit){
    document.querySelector('#place')!.textContent=visit.place
    document.querySelector('#pos')!.textContent=visit.label
    return
  }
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
    const id=String(walkFrame(direction,step))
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
    localStorage.setItem(saveKey,JSON.stringify({chapter,hu,player,slots:home,yan:GAME.yan,away:away(),team,hero,bag:[...bag],moralityChange}))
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
    if(team.length && Number.isInteger(data.chapter) && data.chapter>=0 && data.chapter<=visits.length){
      chapter=data.chapter
      Object.assign(hu,data.hu)
    }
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
  if(team.length) travel.textContent=visits[chapter]?.label??'已得天书'
  travel.disabled=!!team.length && !ready(chapter,bag)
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
    title.textContent=chapter===visits.length?'已得《飛狐外傳》与冷月宝刀':'胡斐同行 · '+visits[chapter].label
    output.textContent=chapter===5?'胡家刀法十级 · 由胡斐出战':chapter===visits.length?'卷一 · 胡苗恩怨已了':'点击此处继续 · 胡斐 '+hu.level+' 级'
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
  const center=project(player)
  const chest=chestAt({x:center.x+dx,y:center.y+dy},slots,project)
  if(chest && chest.triggers.空格===undefined){
    draw()
    promptUser()
    output.textContent='这里已经取过了'
    return
  }
  goal=chest??destination(player,dx,dy)
  const path=route(player,goal,slots,chest?1:undefined)
  function advance(){
    const index=path.shift()
    if(!path.length) goal=undefined
    if(index!==undefined) move(index)
    else draw()
    if(event) return
    if(goal) timer=window.setTimeout(advance,110)
    else if(chest && distance(player,chest)<=1) collect(chest)
  }
  advance()
}
// Chest scripts only change slots, inventory and morality. Finish and save
// the whole pickup immediately, without requiring another tap to dismiss it.
function collect(chest:Slot){
  const id=chest.triggers.空格
  if(id===undefined) return
  const before=new Map(bag)
  let change=0
  for(const msg of script(id,chest)) change+=msg.morality??0
  moralityChange+=change
  draw()
  promptUser()
  const loot=[...bag].flatMap(([i,n])=>{
    const added=n-(before.get(i)??0)
    return added>0?[GAME.items[i]+' × '+added]:[]
  })
  output.textContent='获得 '+loot.join('、')+(change?'　品德 '+change:'')
}
function interact(answer?:boolean){
  if(goal){stopWalking();draw()}
  if(!event){
    const target=nearby()
    if(!target){
      if(team.length) startVisit()
      return
    }
    if(target.slot>=2){collect(target);return}
    const give=!away() && target.slot===0 && bag.has(133)
    event=give?script(target.triggers.物品,target,133):script(target.triggers.空格,target)
  }
  const result=event.next(answer)
  draw()
  if(result.done){
    event=undefined
    finishVisit()
    promptUser()
    return
  }
  action.scrollTop=0
  const msg=result.value
  face.hidden=true
  if(msg.line!==undefined){
    face.src=GAME.frames['face'+msg.face].url
    face.hidden=false
    title.textContent=msg.face===97?'神龙教徒':msg.face?GAME.people[msg.face].name:'我'
    output.textContent=GAME.talk[msg.line]
  }else if(msg.defeat){
    visit=undefined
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
    title.textContent=visit?visit.label+' · 品德 +'+msg.morality:msg.morality<0?'已收入行囊':team.length?'胡斐已入队':'刀谱已归还'
    output.textContent=visit?({28:'获得七心海棠',30:'前往药王庄求解药',41:'获得苗人凤眼毒解药',32:'交付解药',33:'获得冷月宝刀与《飛狐外傳》'} as Record<number,string>)[visit.id]:'本场景道德变化 '+moralityChange
  }else if(msg.ask){
    if(visit?.id===33){
      recover(hu)
      challenge(hu,GAME.people[3],frames,interact)
    }else challenge(hero,GAME.people[1],frames,interact)
  }else if(msg.battle!==undefined){
    const war=GAME.wars.find(w=>w.id===msg.battle)!
    const roster=[war.enemy_1,war.enemy_2,war.enemy_3,war.enemy_4].filter(id=>id>=0)
    const fighter=war.id===4?hu:hero
    function round(index:number){
      const last=index===roster.length-1
      const duel=new Duel(fighter,{...GAME.people[roster[index]]},last?war.exp:0,bag.get(11)??0)
      fight(duel,frames,won=>{
        if(duel.herbs) bag.set(11,duel.herbs)
        else bag.delete(11)
        if(won && !last){
          fighter.inner=Math.min(fighter.max_inner,fighter.inner+30)
          fighter.life=Math.min(fighter.max_life,fighter.life+15)
          round(index+1)
          return
        }
        if(!won && away()) GAME.yan[0].triggers.路过=20
        victory=won
        interact(won)
      },roster.length>1?'救援 '+(index+1)+'/4 · ':'',!last)
    }
    round(0)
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
  await Promise.all([load('miao',new URL('../maps/scenes/scene_024.png',import.meta.url).href),
    load('medicine',new URL('../maps/scenes/scene_049.png',import.meta.url).href),load('yan',new URL('../maps/scenes/scene_050.png',import.meta.url).href),load('map',new URL('../maps/scenes/scene_000.png',import.meta.url).href),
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
    if(team.length){startVisit();return}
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
