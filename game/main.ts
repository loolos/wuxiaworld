// Wires input, scripts and views together. Rules live in core/, demo content in content/.
import images from 'virtual:game-images'
import data from 'virtual:game-data'
import {arm,Duel,firstStrike,type Fighter} from './core/battle'
import {train} from './core/items'
import {directions,destination,route,targetAt} from './core/nav'
import {pack,resumeKey,unpack,type Trail} from './core/resume'
import {clearSave,loadSave,saveKey,serialize} from './core/save'
import {checkpoint,person,slotsOf,visit as markVisited,type State} from './core/state'
import type {Point,Slot} from './core/types'
import {run,rest as restTeam,type Command,type Script,type Context} from './core/vm'
import {canMove,distance,isExit,nearby,slotAt} from './core/world'
import {animated} from './core/scene'
import {canStand,doorstep} from './core/worldmap'
import {owned} from './content/books'
import {HERO,arrival,finishVisit,hint,newGame,openVisit,placeName,ready,replayVisits,skipped,start,talked,target,trips,useText,visits,type Visit} from './content/story'
import {views} from './content/scenes'
import {bearing,goHome,shelter,stepIn,stepOut,travelTo,warpTo} from './content/journey'
import {enter} from './content/places'
import {facePath,loadAll,loadGrids,scenePath,url,warPath} from './ui/assets'
import {choose,fight,fightImages} from './ui/duel'
import {draw as drawScene,project} from './ui/render'
import {hasUpdate} from './ui/update'
import {loadWorld,type WorldAssets} from './ui/worldassets'
import {worldMode} from './ui/worldmode'
import {drawWorld} from './ui/worldview'
import {openMinimap} from './ui/minimap'
import {openBag} from './ui/bag'
import {farewell} from './content/team'

const $=<T extends HTMLElement>(selector:string)=>document.querySelector<T>(selector)!
const canvas=$<HTMLCanvasElement>('canvas')
const action=$('#action')
const face=$<HTMLImageElement>('#action img')
const title=$('strong')
const output=$('output')
const rest=$<HTMLButtonElement>('#rest')
const travel=$<HTMLButtonElement>('#travel')
const question=$<HTMLDialogElement>('#invite')
const GINSENG=11

let state:State=newGame()
let script:Script|undefined
let visit:Visit|undefined
/** War of the running script, so a challenge can show the opponent before the fight. */
let warAhead:number|undefined
let won=false
let undo=()=>{}
/** What it takes to reach the current line again after an update. */
let trail:Trail|undefined
let lastCommand:Command|undefined
/** True while images load or a dialog is open. Input is ignored meanwhile. */
let busy=true
let step=0
let goal:Point|undefined
let walkTimer:number,idleTimer:number
/** Present once the main map has been needed. */
let world:WorldAssets|undefined
const roam=worldMode({canvas,data,state:()=>state,assets:()=>world,blocked:()=>!!script||busy,
  onStep:draw,
  onStop:note=>{draw();prompt();if(note) output.textContent=note},
  onGate:scene=>void guard(enterGate(scene))})

const moveTo=(p:Point)=>canMove(state,data,p)
const fighter=(id:number)=>arm(person(state,data,id),data.skills,data.items)
function draw(){
  const outside=visit?undefined:state.world
  if(outside&&world) drawWorld(canvas,{state,data,assets:world,step:roam.step,goal:roam.goal,target:target(state,data)})
  else drawScene(canvas,{state,data,step,goal,visit})
  const name=outside?'江湖':placeName(data,visit?.scene??state.scene)
  $('#place').textContent=name
  $('#pos').textContent=visit?visit.label:(outside??state.player).x+' · '+(outside??state.player).y
  canvas.setAttribute('aria-label',name+'地图')
  const bagParts=['行囊 ›']
  if(state.team.length) bagParts.push('同行 · '+state.team.map(id=>person(state,data,id).name).join('、'))
  if(state.bag.size) bagParts.push([...state.bag].map(([i,n])=>data.items[i].name+' × '+n).join('　'))
  $('#bag span').textContent=bagParts.join('　')
}
/** Set once the page is about to reload. Hiding the page saves, which would undo a restart. */
let closing=false
function save(){
  if(script||closing) return
  try{localStorage.setItem(saveKey,serialize(state,data))}
  catch{rest.title='本地存储不可用，进度仅在此页面保留'}
}
function show(heading:string,text='',head?:number){
  title.textContent=heading
  output.textContent=text
  face.hidden=head===undefined
  if(head!==undefined) face.src=url(facePath(head))
}
async function sceneImages(scene:number){
  await loadAll([scenePath(scene)])
}

// ---- idle: prompts, walking, picking a target ----

const labelOf=(slot:Slot)=>views[state.scene].labels[slot.slot]?.[0]
/** An item script starts with "is the player using item N". */
function usable(slot:Slot){
  const event=slot.triggers.物品
  const first=event===undefined?undefined:data.events[event].find(i=>i[0]===4)
  return first && state.bag.has(first[1])?first[1]:undefined
}
/** Pickups without dialogue finish at once and need no extra tap. */
const quiet=new Set([0,2,3,13,32,37])
const isPickup=(slot:Slot)=>slot.triggers.空格!==undefined && data.events[slot.triggers.空格].every(i=>quiet.has(i[0]))
function prompt(){
  save()
  const [trip]=trips(state,data)
  const next=state.team.length?visits[state.chapter]:undefined
  travel.hidden=!trip&&!next
  travel.textContent=trip?.label??next?.label??''
  travel.disabled=!trip&&!ready(state.chapter,state.bag)
  rest.textContent=!state.world&&state.scene===0&&[3,4].includes(slotsOf(state,data)[0].triggers.空格??0)?'再访':'歇息'
  if(state.world){compass(state.world);return}
  const target=nearby(state,data)
  if(!target){const {title,text}=hint(state,data);show(title,text);return}
  const item=usable(target)
  const label=labelOf(target)
  show(item!==undefined?useText[item]??'使用'+data.items[item].name:
    label&&views[state.scene].people?.includes(target.slot)?'与'+label+'交谈':isPickup(target)?'取'+(label??'物品'):'查看'+(label??'此处'))
}
/** On the main map the prompt points at the current goal. */
function compass(here:Point){
  const scene=target(state,data)
  if(scene===undefined){show('江湖漫游','已得 '+owned(state)+' 本天书');return}
  const [gate]=data.scenes[scene].gates
  show('前往'+placeName(data,scene)+'　'+bearing(here,gate),'约 '+distance(here,gate)+' 步，也可点顶部按钮直达')
}
function stopWalking(){
  roam.halt()
  clearTimeout(walkTimer)
  goal=undefined
}
function move(index:number){
  if(script||busy) return
  state.direction=index
  const [dx,dy]=directions[index]
  const p={x:state.player.x+dx,y:state.player.y+dy}
  let entered:Slot|undefined
  const moved=moveTo(p)
  if(moved){
    state.player=p
    step=step%6+1
    entered=slotAt(state,data,p,'路过')
  }
  clearTimeout(idleTimer)
  idleTimer=window.setTimeout(()=>{step=0;draw()},130)
  if(entered){
    const walking=goal
    begin(entered.triggers.路过!,entered.slot)
    // A silent script (e.g. stepping through the poisoned thicket with the flower)
    // is over by now: keep walking instead of letting begin() drop the goal.
    if(script===undefined&&walking&&!isExit(state,data,p)) goal=walking
  }
  // A silent script on the gate cell is over by now and must not swallow the exit.
  if(script||busy) return
  if(moved && isExit(state,data,p)){stopWalking();void guard(leave())}
  else {draw();prompt()}
}
function walk(e:MouseEvent){
  if(script||busy) return
  if(state.world){roam.tap(e);return}
  stopWalking()
  const rect=canvas.getBoundingClientRect()
  const dx=(e.clientX-rect.left)*canvas.width/rect.width-Math.floor(canvas.width/2)
  const dy=(e.clientY-rect.top)*canvas.height/rect.height-Math.floor(canvas.height/2)
  const center=project(state.player)
  const objects=slotsOf(state,data).filter(s=>s.x>=0&&labelOf(s)&&!(state.scene===0&&s.slot===0))
  const target=targetAt({x:center.x+dx,y:center.y+dy},objects,project)
  if(target && target.triggers.空格===undefined && target.triggers.物品===undefined){
    draw();prompt()
    output.textContent='这里已经取过了'
    return
  }
  const exit=target?undefined:targetAt({x:center.x+dx,y:center.y+dy},data.scenes[state.scene].exits,project)
  goal=target??exit??destination(state.player,dx,dy+8.5)
  const path=route(state.player,goal,moveTo,target?1:undefined)
  if(!path.length && distance(state.player,goal)>1){
    goal=undefined
    draw();prompt()
    output.textContent='走不到那里'
    return
  }
  const advance=()=>{
    const index=path.shift()
    if(!path.length) goal=undefined
    if(index!==undefined) move(index)
    else draw()
    if(script||busy) return
    if(goal) walkTimer=window.setTimeout(advance,110)
    else if(target && distance(state.player,target)<=1 && isPickup(target)) pickUp(target)
  }
  advance()
}
function pickUp(slot:Slot){
  const before=new Map(state.bag)
  const morality=person(state,data,HERO).morality
  Array.from(run(context(slot.slot),slot.triggers.空格!))
  draw()
  prompt()
  const loot=[...state.bag].flatMap(([i,n])=>{
    const added=n-(before.get(i)??0)
    return added>0?[data.items[i].name+' × '+added]:[]
  })
  const change=person(state,data,HERO).morality-morality
  output.textContent='获得 '+loot.join('、')+(change?'　品德 '+(change>0?'+':'')+change:'')
}

// ---- scripts ----

const context=(slot:number,used?:number):Context=>({state,data,scene:state.scene,slot,used,skip:skipped})
function begin(event:number,slot:number,used?:number){
  stopWalking()
  warAhead=data.events[event].find(i=>i[0]===6)?.[1]
  slotsOf(state,data)
  undo=checkpoint(state)
  trail={before:serialize(state,data),event,slot,used,answers:[]}
  script=run(context(slot,used),event)
  resume()
}
async function beginVisit(){
  if(!ready(state.chapter,state.bag)) return
  const next=visits[state.chapter]
  await loading(sceneImages(next.scene))
  visit=next
  won=false
  warAhead=data.events[visit.event].find(i=>i[0]===6)?.[1]
  undo=checkpoint(state)
  trail={before:serialize(state,data),event:visit.event,slot:visit.slot,visit:state.chapter,answers:[]}
  script=openVisit(state,data)
  resume()
}
function interact(){
  if(busy) return
  if(goal){stopWalking();draw()}
  if(script){resume();return}
  if(state.world) return
  const target=nearby(state,data)
  if(!target){
    if(state.scene===0&&state.team.length&&state.chapter<visits.length) void guard(beginVisit())
    return
  }
  const item=usable(target)
  if(item!==undefined) begin(target.triggers.物品!,target.slot,item)
  else if(target.triggers.空格===undefined) return
  else if(isPickup(target)) pickUp(target)
  else begin(target.triggers.空格,target.slot)
}
function resume(answer?:boolean){
  trail!.answers.push(answer??null)
  const result=script!.next(answer)
  draw()
  if(result.done){
    script=undefined
    trail=undefined
    if(visit && (visits[state.chapter].event!==33||won)) {markVisited(state,visit.scene);finishVisit(state,data)}
    visit=undefined
    draw()
    prompt()
    return
  }
  present(result.value)
}
function present(command:Command){
  lastCommand=command
  action.scrollTop=0
  switch(command.type){
    case 'say':{
      const name=command.face?data.people.find(p=>p.head===command.face)?.name??'':'我'
      show(name,data.talk[command.line],command.face)
      break
    }
    case 'morality':
      show((visit?visit.label+' · ':'')+'品德 '+(command.delta>0?'+':'')+command.delta,visit?.reward||'当前品德 '+person(state,data,HERO).morality)
      break
    case 'note': show('江湖阅历',command.text); break
    case 'missing': show('此处尚未开放','这段剧情需要的功能还没有实现，可以先去别处。'); break
    case 'defeat': void guard(retreat()); break
    case 'battle': void guard(battle(command.war).then(result=>{won=result;resume(result)})); break
    case 'ask':
      if(command.about==='battle' && warAhead!==undefined) void guard(challenge(warAhead).then(resume))
      else{
        busy=true
        $('#question').textContent=command.about==='join'?'邀请同行，一起闯荡江湖？':command.about==='rest'?'在此歇息？':'是否应战？'
        question.returnValue='no'
        question.onclose=()=>{busy=false;resume(question.returnValue==='yes')}
        question.showModal()
      }
  }
}
async function retreat(){
  undo()
  script=undefined
  trail=undefined
  visit=undefined
  await loading(sceneImages(start.scene))
  goHome(state)
  restTeam(state,data)
  draw()
  prompt()
  output.textContent='败退胡斐居，休整后可再战。'
}

// ---- battles ----

/** The scripts were written for group fights. Until those exist, one member fights at a time. */
const ourSide=(war:number)=>data.wars[war].forced?data.wars[war].ours:[HERO,...state.team]
const enemyOf=(war:number,index:number):Fighter=>arm(structuredClone(data.people[data.wars[war].enemies[index]]),data.skills,data.items)
async function battleImages(war:number){
  const {map,enemies}=data.wars[war]
  await loading(loadAll([warPath(map),...ourSide(war).flatMap(id=>fightImages(data.people[id],true)),
    ...enemies.flatMap(id=>fightImages(data.people[id],false))]))
}
async function challenge(war:number):Promise<boolean>{
  await battleImages(war)
  busy=true
  const [id]=ourSide(war)
  if(data.wars[war].forced) restTeam(state,data)
  const hero=fighter(id),enemy=enemyOf(war,0)
  const text=hero.name+' 对 '+enemy.name+' · '+(firstStrike(hero,enemy)===hero?hero.name:enemy.name)+'先手'
  const answer=await choose(hero,enemy,data.wars[war].map,text,['应战'],'改日再来')
  busy=false
  return answer===0
}
async function battle(war:number):Promise<boolean>{
  await battleImages(war)
  busy=true
  const {map,enemies,exp}=data.wars[war]
  for(let i=0;i<enemies.length;i++){
    const last=i===enemies.length-1
    const wave=enemies.length>1?'第 '+(i+1)+'/'+enemies.length+' 名 · ':''
    const enemy=enemyOf(war,i)
    // A fallen member keeps a fifth of the bar after settling, so anyone on the side can step in.
    const ids=ourSide(war),side=ids.map(fighter)
    const pick=side.length>1?await choose(side[0],enemy,map,wave+'由谁出战？',side.map(p=>p.name+' '+p.life+'/'+p.max_life)):0
    const hero=side[pick]
    const duel=new Duel(hero,enemy,last?exp:0,state.bag.get(GINSENG)??0)
    const result=await fight(duel,map,wave,last?'':'休整再战（最多 +15 生命、+30 内力）')
    if(duel.herbs) state.bag.set(GINSENG,duel.herbs)
    else state.bag.delete(GINSENG)
    const gained=train(state,data,ids[pick])
    if(gained>0) notify(hero.name+' 练成 '+data.items[person(state,data,ids[pick]).train_item].name+' ×'+gained)
    if(!result){busy=false;return false}
    if(!last){
      hero.inner=Math.min(hero.max_inner,hero.inner+30)
      hero.life=Math.min(hero.max_life,hero.life+15)
    }
  }
  busy=false
  return true
}

// ---- start-up and buttons ----

async function loading<T>(job:Promise<T>):Promise<T>{
  busy=true
  const timer=setTimeout(()=>show('正在赶路…'),150)
  try{return await job}
  finally{clearTimeout(timer);busy=false}
}
/** A failed download leaves the last saved position playable. */
function guard(job:Promise<unknown>){
  return job.catch(e=>{
    console.error(e)
    busy=true
    show('载入失败，请刷新重试','进度保留在上次存档')
  })
}
/** Walking out of a scene leads to the main map. */
async function leave(){
  if(!talked(state,data)){
    // Step back so that the next attempt starts from inside again.
    state.player={...data.scenes[state.scene].entry}
    draw()
    prompt()
    output.textContent='前路未明，先与胡斐谈谈。'
    return
  }
  try{world=await loading(loadWorld())}
  catch(e){
    console.warn(e)
    state.player={...data.scenes[state.scene].entry}
    draw()
    prompt()
    notify('大地图下载失败，可重试，或用顶部按钮直达')
    return
  }
  stepOut(state,data,world.map)
  draw()
  prompt()
}
/** The player walked into a gate on the main map. */
async function enterGate(scene:number){
  const entry=enter(state,data,scene)
  if(entry.kind==='closed'){
    show(placeName(data,scene),entry.text)
    return
  }
  try{await loading(sceneImages(scene))}
  catch(e){
    console.warn(e)
    prompt()
    notify('场景下载失败，请确认网络后重试')
    return
  }
  if(entry.kind==='visit'){await beginVisit();return}
  stepIn(state,data,scene)
  draw()
  prompt()
}
async function go(){
  if(script||busy) return
  stopWalking()
  const [trip]=trips(state,data)
  if(!trip){await beginVisit();return}
  await loading(sceneImages(trip.scene))
  travelTo(state,trip)
  draw()
  const event=arrival(state,data)
  if(event) begin(event.event,event.slot)
  else prompt()
}
/** The minimap shows everywhere; teleporting needs the world and no running script. */
function openMap(){
  if(busy) return
  stopWalking()
  openMinimap({state,data,goal:target(state,data),canTeleport:!script&&talked(state,data),
    onTeleport:scene=>void guard(teleport(scene)),
    // A running dialogue keeps its line.
    onClose:()=>{if(!script&&!busy){draw();prompt()}}})
}
/** The pack can be browsed while a script runs; its action buttons stay disabled then. */
function openPack(){
  stopWalking()
  openBag({state,data,canOperate:()=>!script&&!busy&&!visit,
    onChange:()=>{save();draw()},
    onLeave:id=>{const event=farewell[id];if(event!==undefined) begin(event,0)},
    // A running dialogue keeps its line.
    onClose:()=>{if(!script&&!busy){draw();prompt()}},
    notify})
}
/** Moves to a visited scene's doorstep. Only the position changes. */
async function teleport(scene:number){
  stopWalking()
  if(!world){
    try{world=await loading(loadWorld())}
    catch(e){console.warn(e);notify('大地图下载失败，可重试');return}
  }
  if(!warpTo(state,data,world.map,scene)) return
  save()
  draw()
  prompt()
}
function takeRest(){
  if(script||busy) return
  stopWalking()
  if(rest.textContent==='再访'){
    // Leaving the yard re-arms Hu Fei's challenge.
    const exit=slotsOf(state,data)[1]
    Array.from(run(context(1),exit.triggers.路过!))
    state.player={...start.player}
  }
  restTeam(state,data)
  save()
  draw()
  prompt()
  const hero=person(state,data,HERO)
  show('气力充沛 · '+hero.level+' 级','生命 '+hero.life+'　内力 '+hero.inner+'　经验 '+hero.exp+'　声望 '+hero.fame)
}
// ---- updates ----

const update=$<HTMLButtonElement>('#update')
const notice=$('#notice')
let noticeTimer:number
let lastCheck=0
function notify(text:string){
  // An open dialog covers everything outside it.
  ;(document.querySelector('dialog[open]')??canvas.parentElement!).append(notice)
  notice.textContent=text
  notice.hidden=false
  clearTimeout(noticeTimer)
  noticeTimer=window.setTimeout(()=>{notice.hidden=true},2600)
}
async function checkUpdate(manual:boolean){
  if(manual){
    if(update.classList.contains('ready')){applyUpdate();return}
    update.disabled=true
    notify('正在检查更新…')
  }
  lastCheck=Date.now()
  try{
    const found=await hasUpdate()
    if(found){
      update.textContent='立即更新'
      update.classList.add('ready')
      notify('发现新版本，点「立即更新」，进度会保留')
    }else if(manual) notify('已是最新版本')
  }catch(e){
    console.warn(e)
    if(manual) notify('检查失败，请确认网络后重试')
  }finally{update.disabled=false}
}
function applyUpdate(){
  if(busy) return
  stopWalking()
  try{
    if(script&&trail&&lastCommand) localStorage.setItem(resumeKey,pack(trail,state,data,lastCommand,won))
    else localStorage.setItem(saveKey,serialize(state,data))
  }catch{
    // Without storage a reload would erase everything, so the player decides.
    if(!confirm('浏览器无法保存进度，更新后会重新开始。仍要更新？')) return
  }
  location.reload()
}
/** Picks up a dialogue that an update interrupted. The note is used once. */
function takeResume(){
  const text=localStorage.getItem(resumeKey)
  if(!text) return
  localStorage.removeItem(resumeKey)
  const found=unpack(text,data,(from,t)=>t.visit===undefined
    ?run({state:from,data,scene:from.scene,slot:t.slot,used:t.used,skip:skipped},t.event)
    :openVisit(from,data,t.visit))
  if(!found||!views[found.state.scene]) return
  ;({state,script,trail,undo,won}=found)
  visit=trail!.visit===undefined?undefined:visits[trail!.visit]
  warAhead=data.events[trail!.event].find(i=>i[0]===6)?.[1]
  return found.command
}
function restart(){
  if(!confirm('清除当前进度并重新开始？')) return
  closing=true
  try{clearSave(localStorage);localStorage.removeItem(resumeKey)}catch{}
  location.reload()
}
const keys=['d','s','a','w']
const arrows=['arrowright','arrowdown','arrowleft','arrowup']
async function init(){
  show('正在载入雪山…')
  Object.assign(data,await loadGrids())
  try{
    const saved=loadSave(localStorage,data,replayVisits)
    if(saved && views[saved.scene]) state=saved
  }catch(e){console.error(e);rest.title='未能读取存档'}
  let pending:Command|undefined
  try{pending=takeResume()}catch(e){console.error(e)}
  // Never leave the player inside a wall that an older version did not have.
  if(state.world){
    try{
      world=await loadWorld()
      if(!canStand(world.map,state.world)) state.world=doorstep(world.map,data,state.scene)
    }catch(e){
      console.warn(e)
      shelter(state,data)
      notify('大地图下载失败，先回到'+data.scenes[state.scene].name)
    }
  }
  if(!script && !state.world && !moveTo(state.player)){
    const p=[...Array(64*64).keys()].map(i=>({x:i%64,y:i>>6})).filter(moveTo)
      .filter(p=>route(p,data.scenes[state.scene].entry,moveTo).length)
      .sort((a,b)=>distance(a,state.player)-distance(b,state.player))[0]
    if(p) state.player=p
  }
  await loadAll(Object.keys(images).filter(p=>p.startsWith('sprites/MMAP/')))
  await sceneImages(state.scene)
  if(visit) await sceneImages(visit.scene)
  busy=false
  draw()
  if(pending) present(pending)
  else prompt()
  new ResizeObserver(draw).observe(canvas)
  // Figures move by themselves. Nothing is redrawn where nobody does.
  setInterval(()=>{
    if(document.hidden||busy||state.world&&!visit||document.querySelector('dialog[open]')) return
    if(slotsOf(state,data,visit?.scene??state.scene).some(s=>s.x>0&&animated(s))) draw()
  },120)
  canvas.addEventListener('click',walk)
  action.addEventListener('click',interact)
  $('#restart').addEventListener('click',restart)
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach(button=>{
    const index=keys.indexOf(button.dataset.key!)
    // Outside, a button keeps walking while it is held. The click that follows is then spent.
    let spent=false
    button.onpointerdown=()=>{
      spent=!!state.world
      if(spent) roam.hold(index)
    }
    button.onpointerup=button.onpointercancel=button.onpointerleave=()=>{if(spent) roam.release()}
    button.oncontextmenu=e=>e.preventDefault()
    button.onclick=()=>{
      if(spent){spent=false;return}
      stopWalking()
      if(!state.world) move(index)
    }
  })
  travel.onclick=()=>void guard(go())
  $('#bag').addEventListener('click',openPack)
  $('#map').onclick=openMap
  rest.onclick=takeRest
  update.onclick=()=>void checkUpdate(true)
  void checkUpdate(false)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){if(state.world){roam.halt();save()}}
    else if(Date.now()-lastCheck>600_000) void checkUpdate(false)
  })
  let held=-1
  window.onkeyup=e=>{
    const key=e.key.toLowerCase()
    if(held>=0 && Math.max(keys.indexOf(key),arrows.indexOf(key))===held){held=-1;roam.release()}
  }
  window.onblur=()=>{held=-1;roam.release()}
  window.onkeydown=e=>{
    if(document.querySelector('dialog[open]')||e.ctrlKey||e.altKey||e.metaKey) return
    const key=e.key.toLowerCase()
    if(key==='b'){
      const active=document.activeElement as HTMLElement|null
      if(active&&(active.tagName==='INPUT'||active.tagName==='TEXTAREA'||active.tagName==='SELECT'||active.isContentEditable)) return
      openPack()
      return
    }
    const index=Math.max(keys.indexOf(key),arrows.indexOf(key))
    if(key==='r') restart()
    if(index>=0){
      e.preventDefault()
      if(state.world){
        // The browser's own key repeat is uneven, so one press starts a steady walk.
        if(!e.repeat){held=index;roam.hold(index)}
        // A key held through a gate must not carry on inside.
      }else if(held!==index){stopWalking();move(index)}
    }
    if(key===' '){e.preventDefault();if(!e.repeat) interact()}
  }
}
init().catch(e=>{show('载入失败，请刷新重试');console.error(e)})
