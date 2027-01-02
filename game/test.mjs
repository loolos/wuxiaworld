import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readdirSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {loadData,imagePaths} from './build/data.mjs'
import {arm,attenuation,damage,Duel,firstStrike,settle} from './core/battle.ts'
import {equip,refusal,take,train,trainNeed,unequip,userOf} from './core/items.ts'
import {destination,directions,route,targetAt,walkFrame} from './core/nav.ts'
import {canStand,cellFrom,doorstep,gateAt,isWater,minimapPoint,parseWorld,visibleRows,worldRoute} from './core/worldmap.ts'
import {pack,unpack} from './core/resume.ts'
import {clearSave,deserialize,legacyKey,loadSave,saveKey,serialize} from './core/save.ts'
import {checkpoint,give,join,leave,person,slotsOf,SLOTS,visit} from './core/state.ts'
import {missing,run} from './core/vm.ts'
import {act,aims,area,autoplay,choose,distance,finish,move,movesOf,onTurn,reach as walkable,RULES,setup,solid,stepsOf,unitAt} from './core/tactics.ts'
import {effectPaths,effects} from './content/effects.ts'
import {picture} from './core/scene.ts'
import {canMove,isExit,isFloor,nearby,slotAt,tileAt} from './core/world.ts'
import {arrival,finishVisit,hint,newGame,openVisit,placeName,ready,replayVisits,skipped,target,trips,visits} from './content/story.ts'
import {blades,owned} from './content/books.ts'
import {views} from './content/scenes.ts'
import {farewell,mayLeave} from './content/team.ts'
import {enter,mapped} from './content/places.ts'
import {bearing,goHome,shelter,stepIn,stepOut,travelTo,warpTo} from './content/journey.ts'

const data=loadData()
const playable=JSON.parse(readFileSync(new URL('./content/playable.json',import.meta.url)))
const context=(state,slot,more={})=>({state,data,scene:state.scene,slot,skip:skipped,...more})
const event=(state,id,slot,more)=>run(context(state,slot,more),id)
/** Runs a script to the end. `answer` gives the reply to each question or battle. */
function play(script,answer=()=>true){
  const log=[]
  let n=script.next()
  while(!n.done){
    log.push(n.value)
    n=script.next(['ask','battle'].includes(n.value.type)?answer(n.value):undefined)
  }
  return log
}
const lines=log=>log.filter(c=>c.type==='say').map(c=>c.line)
const at=(scene,x,y)=>Object.assign(newGame(),{scene,player:{x,y}})
const fighter=id=>arm(structuredClone(data.people[id]),data.skills)
function withHu(){
  const state=newGame()
  join(state,data,1)
  return state
}
const memory=init=>{
  const map=new Map(Object.entries(init??{}))
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),map}
}

test('胡斐阻挡、墙壁与边界',()=>{
  const state=newGame()
  assert.equal(canMove(state,data,{x:24,y:19}),false)
  assert.equal(canMove(state,data,{x:24,y:20}),true)
  assert.equal(canMove(state,data,{x:24,y:18}),false)
  assert.equal(canMove(state,data,{x:-1,y:20}),false)
})
test('七句全部结束后才改写入口',()=>{
  const state=newGame(),slot=slotsOf(state,data)[0]
  const script=event(state,1,0)
  for(let i=0;i<7;i++){
    assert.equal(script.next().value.line,i)
    assert.ok(data.talk[i])
    assert.equal(slot.triggers.空格,1)
  }
  assert.ok(script.next().done)
  assert.deepEqual(slot.triggers,{空格:2,物品:10})
})
test('开箱发放物品并移除入口',()=>{
  const state=newGame()
  for(const slot of slotsOf(state,data).slice(2,4)){
    assert.deepEqual(play(event(state,slot.triggers.空格,slot.slot)),[{type:'morality',delta:-1}])
    assert.equal(slot.triggers.空格,undefined)
    assert.equal(slot.anim[0],2468)
  }
  assert.deepEqual([...state.bag],[[11,3],[174,150]])
  assert.equal(person(state,data,0).morality,48)
})
test('屏幕偏移反算等距网格并限制边界',()=>{
  const p={x:24,y:20}
  assert.deepEqual(destination(p,72,0),{x:26,y:18})
  assert.deepEqual(destination(p,0,-36),{x:22,y:18})
  assert.deepEqual(destination(p,-3000,0),{x:2,y:60})
})
test('点击胡斐停在邻格，绕过障碍',()=>{
  const p={x:24,y:20}
  const free=q=>q.x>=2&&q.y>=2&&q.x<=60&&q.y<=60&&!(q.x===24&&q.y===19)
  assert.deepEqual(route(p,{x:24,y:19},free),[])
  assert.equal(route(p,{x:24,y:18},free).length,4)
})
test('四个等距方向使用对应的站立帧和六张行走帧',()=>{
  const origin={x:30,y:30}
  for(const [dx,dy,first] of [[18,9,2508],[-18,9,2522],[-18,-9,2515],[18,-9,2501]]){
    const target=destination(origin,dx,dy)
    const path=route(origin,target,()=>true)
    assert.equal(path.length,1)
    assert.deepEqual(directions[path[0]],[target.x-origin.x,target.y-origin.y])
    for(let step=0;step<=6;step++){
      assert.equal(walkFrame(path[0],step),first+step)
      assert.ok(data.walkers[first+step])
    }
  }
})
// Buffer may share a pooled ArrayBuffer; hand parseWorld an independent copy.
const compressed=readFileSync(new URL('./content/world/map.dat',import.meta.url))
const decompressed=gunzipSync(compressed)
const world=parseWorld(decompressed.buffer.slice(decompressed.byteOffset,decompressed.byteOffset+decompressed.byteLength))
test('大地图阻挡与水格数量',()=>{
  let blocked=0,water=0
  for(const flag of world.flags){ if(flag&1) blocked++; if(flag&2) water++ }
  assert.equal(blocked,16097)
  assert.equal(water,79264)
})
test('parseWorld 拒绝错误长度',()=>{
  assert.throws(()=>parseWorld(new ArrayBuffer(100)))
})
test('gateAt 查入口且缓存',()=>{
  assert.equal(gateAt(data,{x:85,y:93}),0)
  assert.equal(gateAt(data,{x:86,y:93}),0)
  assert.equal(gateAt(data,{x:84,y:93}),undefined)
  assert.equal(data.scenes.filter(s=>s.gates.length>0).length,79)
})
test('门前格与设计文档一致',()=>{
  assert.deepEqual(doorstep(world,data,0),{x:84,y:93})
  assert.deepEqual(doorstep(world,data,5),{x:64,y:52})
  assert.deepEqual(doorstep(world,data,24),{x:223,y:187})
  assert.deepEqual(doorstep(world,data,49),{x:323,y:318})
  assert.deepEqual(doorstep(world,data,50),{x:396,y:374})
  for(const id of [4,13,14,82,83]) assert.equal(doorstep(world,data,id),undefined)
  assert.equal(data.scenes.filter((_,id)=>doorstep(world,data,id)!==undefined).length,79)
})
test('worldRoute 最后一步踏上入口且不经过其他入口',()=>{
  const path=worldRoute(world,data,{x:84,y:93},{x:64,y:51})
  assert.ok(path.length>0&&path.length<=80)
  let at={x:84,y:93}
  for(const step of path) at={x:at.x+directions[step][0],y:at.y+directions[step][1]}
  assert.deepEqual(at,{x:64,y:51})
  let p={x:84,y:93}
  for(const step of path.slice(0,-1)){
    p={x:p.x+directions[step][0],y:p.y+directions[step][1]}
    assert.equal(gateAt(data,p),undefined)
  }
})
test('worldRoute 目标为入口时走到同一场景的任意入口',()=>{
  const path=worldRoute(world,data,{x:84,y:93},{x:120,y:341})
  assert.ok(path.length>0)
  let at={x:84,y:93}
  for(const step of path) at={x:at.x+directions[step][0],y:at.y+directions[step][1]}
  assert.ok(data.scenes[17].gates.some(g=>g.x===at.x&&g.y===at.y))
})
test('所有场景的每个入口都能从 (84,93) 走到',()=>{
  for(const [id,scene] of data.scenes.entries()){
    for(const gate of scene.gates){
      const path=worldRoute(world,data,{x:84,y:93},gate)
      assert.ok(path.length>0,`scene ${id} gate ${gate.x},${gate.y}`)
      let at={x:84,y:93}
      for(const step of path) at={x:at.x+directions[step][0],y:at.y+directions[step][1]}
      assert.ok(scene.gates.some(g=>g.x===at.x&&g.y===at.y),`scene ${id} ended at ${at.x},${at.y}`)
    }
  }
})
test('worldRoute 的 limit 超出范围返回空数组',()=>{
  assert.deepEqual(worldRoute(world,data,{x:84,y:93},{x:120,y:341},10),[])
})
test('route 在大坐标上不冲突',()=>{
  assert.equal(route({x:100,y:100},{x:101,y:164},()=>true).length,65)
})
test('水可站、入口格不可站',()=>{
  let waterCell
  for(let i=0;i<world.flags.length&&!waterCell;i++) if(world.flags[i]&2) waterCell={x:i%480,y:Math.floor(i/480)}
  assert.ok(waterCell)
  assert.equal(isWater(world,waterCell),true)
  assert.equal(canStand(world,waterCell),waterCell.x>=10&&waterCell.x<=470&&waterCell.y>=10&&waterCell.y<=470)
  assert.equal(canStand(world,{x:85,y:93}),false)
})
test('点击箱体或标签锁定同一木箱',()=>{
  const project=({x,y})=>({x:18*(x-y),y:9*(x+y)})
  const chests=slotsOf(newGame(),data).slice(2,4)
  for(const chest of chests){
    const {x,y}=project(chest)
    for(const dy of [0,12,26,33]) assert.equal(targetAt({x,y:y-dy},chests,project),chest)
  }
  assert.equal(targetAt(project({x:24,y:19}),chests,project),undefined)
})

test('切磋可拒绝，事件入口保持原状',()=>{
  const state=newGame(),before=structuredClone(slotsOf(state,data))
  const log=play(event(state,2,0),()=>false)
  assert.deepEqual(log.map(c=>c.type),['say','ask'])
  assert.deepEqual(slotsOf(state,data),before)
})
for(const won of [true,false]) test('切磋分支与再访 '+won,()=>{
  const hero=fighter(0),duel=new Duel(hero,fighter(1),data.wars[0].exp,0)
  while(duel.won===undefined) duel.play(won?'guard':'attack',()=>.5)
  assert.equal(duel.won,won)
  assert.ok(hero.life>=hero.max_life/5)
  assert.equal(hero.level,won?3:1)
  assert.throws(()=>duel.play('attack'))
  const state=newGame(),slots=slotsOf(state,data)
  const log=play(event(state,2,0),c=>c.type==='ask'||won)
  assert.deepEqual(log.slice(0,4).map(c=>c.line??c.war??c.about),[18,'battle',19,0])
  assert.equal(log[4].line,won?9:7)
  assert.equal(slots[0].triggers.空格,won?3:4)
  assert.equal(slots[1].triggers.路过,won?8:9)
  play(event(state,slots[1].triggers.路过,1))
  assert.equal(slots[0].triggers.空格,won?5:6)
})
test('再访按原脚本选择战斗与奖励',()=>{
  for(const [id,war,exp] of [[5,7,50],[6,0,150]]){
    const log=play(event(newGame(),id,0),c=>c.type==='ask')
    assert.equal(log.find(c=>c.type==='battle').war,war)
    assert.equal(data.wars[war].exp,exp)
  }
})
test('距离衰减、内力消耗与生命下限',()=>{
  const hero=fighter(0),enemy=fighter(1)
  assert.equal(attenuation(10),2/3)
  assert.ok(damage(enemy,hero,1,()=>.5)>damage(enemy,hero,9,()=>.5))
  hero.inner=0
  const duel=new Duel(hero,enemy,150,1)
  assert.throws(()=>duel.play('guard'))
  duel.play('herb',()=>.5)
  assert.equal(duel.herbs,0)
  hero.life=0
  settle(hero,0)
  assert.equal(hero.life,7)
})

test('阎基伏击胜负分支与刀谱获取',()=>{
  for(const won of [false,true]){
    const state=at(50,20,19),slots=slotsOf(state,data)
    assert.deepEqual(arrival(state,data),{event:20,slot:0})
    const undo=checkpoint(state)
    const log=play(event(state,20,0),()=>won)
    assert.equal(log.find(c=>c.type==='battle').war,1)
    assert.equal(log.at(-1).type==='defeat',!won)
    assert.equal(slots[0].triggers.路过,undefined)
    if(!won){
      undo()
      assert.deepEqual(arrival(state,data),{event:20,slot:0})
      continue
    }
    assert.equal(arrival(state,data),undefined)
    play(event(state,22,2))
    assert.equal(state.bag.get(133),1)
  }
})
test('交还缺页后可暂缓邀请，入队时交出随身物品',()=>{
  const state=newGame(),slots=slotsOf(state,data)
  play(event(state,1,0))
  play(event(state,13,2))
  state.bag.set(133,1)
  play(event(state,10,0))
  assert.ok(state.bag.has(133))
  play(event(state,10,0,{used:133}),()=>false)
  assert.equal(slots[0].triggers.空格,11)
  assert.equal(slots[2].triggers.空格,undefined)
  assert.ok(!state.bag.has(133))
  play(event(state,11,0))
  assert.deepEqual(state.team,[1])
  assert.equal(slots[0].triggers.空格,undefined)
  assert.equal(state.bag.get(135),1)
  assert.equal(state.bag.get(11),13)
})
test('路过触发的脚本能看到队友',()=>{
  // Event 27 stays silent without Hu Fei and arms Yan Ji's slot with him.
  for(const state of [newGame(),withHu()]){
    state.scene=50
    const slot=slotAt(state,data,{x:32,y:24},'路过')
    play(event(state,slot.triggers.路过,slot.slot))
    assert.equal(slotsOf(state,data)[1].triggers.空格,state.team.length?28:undefined)
  }
})
test('胡斐同行，追回七心海棠、求药、治眼、胡苗决战取书',()=>{
  const state=withHu(),wars=[]
  for(let i=0;i<visits.length;i++){
    assert.ok(ready(i,state.bag))
    const log=play(openVisit(state,data))
    wars.push(...log.filter(c=>c.type==='battle').map(c=>c.war))
    for(const line of lines(log)) assert.ok(data.talk[line])
    assert.ok(!log.some(c=>c.type==='defeat'))
    finishVisit(state,data)
  }
  assert.deepEqual(wars,[2,3,4])
  assert.equal(state.bag.get(144),1)
  assert.equal(state.bag.get(116),1)
  assert.deepEqual(state.player,{x:24,y:20})
  assert.equal(ready(visits.length,state.bag),false)
  assert.equal(trips(state,data)[0].scene,5)
  const hu=fighter(1)
  Object.assign(hu,person(state,data,1))
  arm(hu,data.skills)
  const duel=new Duel(hu,fighter(3),500,0)
  while(duel.won===undefined) duel.play(hu.inner>=5?'guard':'attack',()=>.5)
  assert.ok(duel.won)
})
test('无药不可治眼，拒战或落败不发书',()=>{
  assert.equal(ready(4,new Map()),false)
  for(const accept of [false,true]){
    const state=withHu()
    replayVisits(state,data,5)
    play(openVisit(state,data),c=>c.type==='ask'&&accept)
    assert.ok(!state.bag.has(144))
  }
})

function reach(state,target,radius=0){
  const path=route(state.player,target,p=>canMove(state,data,p),radius)
  const seen=[]
  const p={...state.player}
  for(const d of path){
    p.x+=directions[d][0];p.y+=directions[d][1]
    const slot=slotAt(state,data,p,'路过')
    if(slot&&!seen.includes(slot.slot)) seen.push(slot.slot)
  }
  return {ok:Math.abs(p.x-target.x)+Math.abs(p.y-target.y)<=radius,seen,p}
}
test('雪山山洞：两战雪怪、军刀开门、取《雪山飛狐》',()=>{
  const state=withHu()
  Object.assign(state,{scene:5,player:{x:17,y:47}})
  const slots=slotsOf(state,data)
  // The chest itself is solid, so the hero stops beside it.
  assert.equal(canMove(state,data,{x:21,y:37}),false)
  assert.deepEqual(reach(state,{x:22,y:37}).seen,[0])
  assert.equal(canMove(state,data,{x:26,y:37}),false)
  assert.deepEqual(route(state.player,{x:22,y:37},p=>canMove(state,data,p)&&!(p.x===28&&p.y===37)),[])
  assert.equal(play(event(state,49,0))[1].war,5)
  assert.equal(slots[0].triggers.路过,undefined)
  // The yetis are gone from view and out of the way.
  assert.deepEqual([slots[1],slots[2]].map(s=>[s.block,s.anim[0]]),[[0,-1],[0,-1]])
  assert.equal(canMove(state,data,{x:26,y:37}),true)
  play(event(state,51,7))
  assert.equal(state.bag.get(34),1)
  const door=reach(state,{x:20,y:22})
  assert.ok(door.ok)
  assert.deepEqual(door.seen,[6])
  assert.equal(play(event(state,50,6))[1].war,6)
  // The treasure room stays closed until the saber is used.
  assert.equal(reach(state,{x:17,y:15}).ok,false)
  play(event(state,53,8))
  assert.equal(isFloor(state,data,{x:21,y:21}),false)
  play(event(state,53,8,{used:135}))
  assert.equal(isFloor(state,data,{x:21,y:21}),true)
  assert.ok(reach(state,{x:17,y:15}).ok)
  state.player={x:17,y:15}
  assert.equal(nearby(state,data).slot,9)
  play(event(state,54,9))
  assert.equal(state.bag.get(145),1)
})
test('可玩场景中的每个触发点都走得到',()=>{
  for(const [scene,start] of [[0,{x:24,y:20}],[50,{x:20,y:19}],[5,{x:17,y:47}]]){
    const state=Object.assign(newGame(),{scene,player:start})
    assert.ok(canMove(state,data,start))
    if(scene===5) state.tiles[5]={'1,21,21':0}
    for(const slot of slotsOf(state,data).filter(s=>s.x>=0)){
      const radius=slot.triggers.路过===undefined?1:0
      assert.ok(reach(state,slot,radius).ok,scene+'/'+slot.slot)
    }
  }
})

test('入口与出口走得通，步行进屋必经阎基伏击',()=>{
  for(const [scene,inside] of [[0,{x:24,y:20}],[50,{x:20,y:19}],[5,{x:22,y:37}]]){
    const {entry,exits}=data.scenes[scene]
    const state=Object.assign(newGame(),{scene,player:{...entry}})
    assert.ok(canMove(state,data,entry),'入口 '+scene)
    assert.ok(!isExit(state,data,entry))
    assert.ok(exits.length)
    for(const exit of exits){
      assert.ok(reach(state,exit).ok,'出口 '+scene)
      assert.ok(isExit(state,data,exit))
    }
    const walked=reach(state,inside)
    assert.ok(walked.ok)
    if(scene!==50) continue
    assert.ok(walked.seen.includes(0))
    const detour=route(entry,inside,p=>canMove(state,data,p)&&!(p.x===23&&p.y===21))
    assert.deepEqual(detour,[])
  }
})
test('场景网格：水面与建筑挡路，事件槽与槽位层一致',()=>{
  const state=newGame()
  let water=0
  for(let scene=0;scene<100;scene++) for(let y=2;y<=60;y++) for(let x=2;x<=60;x++){
    if(tileAt(state,data,scene,1,x,y)>0) assert.equal(isFloor(state,data,{x,y},scene),false)
    else if([179,181,261,511,662,665,674].includes(tileAt(state,data,scene,0,x,y)>>1)){
      water++
      assert.equal(isFloor(state,data,{x,y},scene),false)
    }
  }
  assert.ok(water>0)
  data.scenes.forEach(({slots},scene)=>{
    for(const {slot,x,y} of slots) assert.equal(tileAt(state,data,scene,3,x,y),slot,scene+'/'+slot)
  })
})
test('没有地面贴图的格子可以走：鴛鴦刀山洞两把刀开门后才能进内洞',()=>{
  const state=newGame()
  Object.assign(state,{scene:79,player:{...data.scenes[79].entry}})
  const near=p=>route(state.player,p,q=>canMove(state,data,q)).length
  const places=slotsOf(state,data)
  assert.ok(near(data.scenes[79].exits[0])>0)
  for(const slot of [0,1,4,5]) assert.ok(near(places[slot])>0,'外洞 '+slot)
  for(const slot of [2,3,6]) assert.equal(near(places[slot]),0,'内洞 '+slot)
  state.tiles[79]={'1,23,39':0,'1,24,39':0}
  for(const slot of [2,3,6]) assert.ok(near(places[slot])>0,'开门后 '+slot)
})
test('苗人鳳只在屋内养伤，旧存档里院中的那个也会移走',()=>{
  const state=withHu()
  replayVisits(state,data,6)
  const check=s=>{
    const slots=slotsOf(s,data,24)
    assert.deepEqual([slots[1].block,slots[1].anim[0],slots[1].triggers],[0,-1,{}])
    assert.deepEqual([slots[8].x,slots[8].y,slots[8].anim[0],slots[8].triggers.空格],[17,23,5216,34])
  }
  check(state)
  const saved=JSON.parse(serialize(state,data))
  saved.slots[24]=saved.slots[24].filter(s=>s.slot!==1)
  check(deserialize(JSON.stringify(saved),data))
  // Before the cure, an older save has nobody indoors yet.
  const early=withHu()
  replayVisits(early,data,4)
  const resumed=deserialize(serialize(early,data),data)
  assert.equal(slotsOf(resumed,data,24)[1].anim[0],-1)
  replayVisits(resumed,data,6)
  check(resumed)
})
test('小地图地点：目标、去过的和开放的场景都显示',()=>{
  const state=newGame()
  assert.deepEqual(mapped(state,data),[0,5,24,49,50])
  assert.deepEqual(mapped(state,data,64),[0,5,24,49,50,64])
  state.visited.push(59)
  assert.deepEqual(mapped(state,data),[0,5,24,49,50,59])
  state.opened=data.scenes.map((_,i)=>i)
  assert.deepEqual(mapped(state,data),[0,5,24,49,50,59,64,79])
})
test('天书计数与两个山洞的名称',()=>{
  const state=newGame()
  assert.equal(owned(state),0)
  for(const id of [143,144,145,157,158]) give(state,id,1)
  assert.equal(owned(state),3)
  assert.deepEqual([5,79,7].map(id=>placeName(data,id)),['雪山山洞','北方山洞','山洞'])
  state.opened=[5,79]
  state.bag.delete(157)
  for(const id of [187,188]) give(state,id,1)
  assert.deepEqual(trips(state,data).map(t=>[t.label,t.scene]),[['去北方山洞',79]])
})
test('操作码 38：整个场景替换同一贴图，并写进存档',()=>{
  const state=newGame()
  const count=picid=>{
    let n=0
    for(let y=0;y<64;y++) for(let x=0;x<64;x++) if(tileAt(state,data,5,1,x,y)===picid) n++
    return n
  }
  const old=tileAt(state,data,5,1,21,21)
  const before=count(old),target=count(4064)
  assert.ok(old>0&&before>0&&old!==4064)
  play(run({state,data:{...data,events:{1:[[38,-2,1,old,4064]]}},scene:5,slot:0},1))
  assert.equal(count(old),0)
  assert.equal(count(4064),before+target)
  assert.equal(deserialize(serialize(state,data),data).tiles[5]['1,21,21'],4064)
})
test('动画：循环、停顿与脚本摆好的姿势',()=>{
  const slot=anim=>({slot:0,x:1,y:1,block:0,triggers:{},anim})
  const at=(s,n)=>picture(s,n*120)
  const loop=slot([100,104,100,0])
  assert.deepEqual([0,1,2,3].map(n=>at(loop,n)),[100,102,104,100])
  const slow=slot([100,102,100,2])
  assert.deepEqual([0,1,2,3,4].map(n=>at(slow,n)),[100,102,100,100,100])
  assert.equal(at(slot([200,104,100,0]),1),200)
  assert.equal(at(slot([-1,104,100,0]),1),-1)
  assert.equal(at(slot([100,100,100,0]),5),100)
})
test('旧存档：原先不知道位置的槽补上原版坐标，改过的内容不变',()=>{
  const state=newGame()
  const base=slotsOf(state,data,50)[6]
  const saved=JSON.parse(serialize(state,data))
  saved.slots={50:[{slot:6,x:-1,y:-1,block:1,triggers:{空格:21},anim:[5168,-1,-1,0]}]}
  const slot=deserialize(JSON.stringify(saved),data).slots[50][6]
  assert.deepEqual([slot.x,slot.y,slot.block,slot.triggers,slot.anim[0]],[base.x,base.y,1,{空格:21},5168])
})
test('旧存档：已经打退的雪怪不会回来，还没打的照常拦路',()=>{
  const state=withHu()
  Object.assign(state,{scene:5,player:{x:17,y:47}})
  play(event(state,49,0))
  // Older versions could not write the slots of the yetis themselves.
  const saved=JSON.parse(serialize(state,data))
  saved.slots[5]=saved.slots[5].filter(s=>s.slot===0)
  const loaded=deserialize(JSON.stringify(saved),data)
  assert.deepEqual(loaded.slots[5],state.slots[5])
  assert.equal(canMove(loaded,data,{x:26,y:37}),true)
  assert.equal(loaded.slots[5][3].block,1)
})
test('每个场景补齐 200 个事件槽',()=>{
  const state=newGame()
  for(let scene=0;scene<100;scene++){
    const slots=slotsOf(state,data,scene)
    assert.equal(slots.length,SLOTS)
    assert.ok(slots.every((s,i)=>s.slot===i))
  }
})
test('1,018 个事件逐一执行，全部分支不出错',()=>{
  let gaps=0
  const seen=new Set()
  for(const id of Object.keys(data.events)) for(const answer of [true,false]) for(const rich of [true,false]){
    const state=newGame()
    if(rich){
      state.team=[1]
      for(let i=1;i<200;i++) state.bag.set(i,999)
    }
    const log=play(event(state,+id,0,rich?{used:data.events[id].find(i=>i[0]===4)?.[1]}:{}),()=>answer)
    for(const c of log) if(c.type==='missing') seen.add(c.op)
    gaps+=log.length
  }
  assert.ok(gaps>0)
  assert.ok([...seen].every(op=>missing.has(op)))
})
test('操作码：离队、触发偏移、品德判断、学武、放书计数',()=>{
  const patched=events=>({...data,events})
  const go=(state,script,more)=>play(run({state,data:patched({1:script}),scene:0,slot:0,...more},1))
  let state=withHu()
  go(state,[[21,1]])
  assert.deepEqual(state.team,[])
  slotsOf(state,data)[0].triggers={空格:5}
  go(state,[[26,-2,0,2,3,4]])
  assert.deepEqual(slotsOf(state,data)[0].triggers,{空格:7})
  for(const [low,item] of [[40,1],[60,2]]){
    state=newGame()
    go(state,[[28,0,low,100,0,4],[2,1,1],[7],[2,2,1]])
    assert.deepEqual([...state.bag],[[item,1]])
  }
  state=newGame()
  go(state,[[33,0,67,0],[33,0,67,0],[48,0,20]])
  assert.deepEqual(person(state,data,0).skills.at(-1),[67,100])
  assert.equal(person(state,data,0).max_life,52)
  for(const done of [true,false]){
    state=newGame()
    for(const s of slotsOf(state,data,83).slice(11,done?25:24)) s.anim[0]=4664
    go(state,[[61,0,4],[2,1,1],[7],[2,2,1]])
    assert.deepEqual([...state.bag],[[done?1:2,1]])
  }
})

test('存档只写改动，读回后一致',()=>{
  const state=withHu()
  play(event(state,1,0))
  replayVisits(state,data,6)
  slotsOf(state,data,83)
  visit(state,50)
  const text=serialize(state,data)
  assert.ok(text.length<20000)
  const back=deserialize(text,data)
  assert.equal(serialize(back,data),text)
  assert.deepEqual(slotsOf(back,data,24),slotsOf(state,data,24))
  assert.deepEqual(back.bag,state.bag)
  assert.equal(deserialize('{"version":1}',data),undefined)
})
test('大地图字段存取往返一致',()=>{
  const state=withHu()
  state.world={x:85,y:93}
  state.door={x:84,y:93}
  visit(state,5)
  visit(state,5)
  visit(state,24)
  visit(state,50)
  const text=serialize(state,data)
  const back=deserialize(text,data)
  assert.deepEqual(back.world,{x:85,y:93})
  assert.deepEqual(back.door,{x:84,y:93})
  assert.deepEqual(back.visited,[0,5,24,50])
  assert.equal(serialize(back,data),text)
})
test('读档补齐 visited：含胡斐且人在场景 5 时含 0、5、50',()=>{
  const raw=JSON.parse(serialize(at(5,17,48),data))
  raw.visited=[0]
  raw.team=[1]
  const back=deserialize(JSON.stringify(raw),data)
  assert.deepEqual(back.visited,[0,5,50])
})
test('读档补齐 visited：场景 5 有改动时含 5',()=>{
  const state=newGame()
  const first=slotsOf(state,data,5)[0]
  first.block=first.block===1?0:1
  const raw=JSON.parse(serialize(state,data))
  assert.ok('5' in raw.slots)
  raw.visited=[0]
  const back=deserialize(JSON.stringify(raw),data)
  assert.deepEqual(back.visited,[0,5])
})
test('读档保留已有 visited 且去重，丢弃无效编号',()=>{
  const raw=JSON.parse(serialize(newGame(),data))
  raw.visited=[24,24,999,-1,1.5]
  raw.team=[1]
  const back=deserialize(JSON.stringify(raw),data)
  assert.deepEqual(back.visited,[24,0,50])
  assert.equal(back.visited.filter(v=>v===24).length,1)
})
test('缺大地图字段的 v2 存档补全 visited',()=>{
  for(const [make,expected] of [
    [()=>newGame(),[0]],
    [()=>withHu(),[0,50]],
  ]){
    const raw=JSON.parse(serialize(make(),data))
    delete raw.world
    delete raw.door
    delete raw.visited
    const back=deserialize(JSON.stringify(raw),data)
    assert.deepEqual(back.visited,expected)
    assert.equal(back.world,undefined)
    assert.equal(back.door,undefined)
  }
})
test('world 超出范围时存档仍可读且 world 为空',()=>{
  const raw=JSON.parse(serialize(newGame(),data))
  raw.world={x:9999,y:1}
  raw.door={x:85.5,y:93}
  const back=deserialize(JSON.stringify(raw),data)
  assert.ok(back)
  assert.equal(back.world,undefined)
  assert.equal(back.door,undefined)
})
test('旧版 v1 迁移后 visited 含 0 和 50',()=>{
  const old={player:{x:30,y:28},slots:structuredClone(data.scenes[0].slots),team:[1],hero:{...data.people[0]},bag:[]}
  const store=memory({[legacyKey]:JSON.stringify(old)})
  const state=loadSave(store,data,replayVisits)
  assert.ok(state.visited.includes(0))
  assert.ok(state.visited.includes(50))
})
test('续接恢复时 world 与 door 被清掉',()=>{
  const state=at(50,20,19)
  state.world={x:396,y:374}
  state.door={x:395,y:374}
  const trail={event:20,slot:0,before:serialize(state,data),answers:[]}
  const open=(s,t)=>event(s,t.event,t.slot)
  const script=open(state,trail)
  trail.answers.push(null)
  const result=script.next()
  assert.ok(!result.done)
  state.world=undefined
  state.door=undefined
  const back=unpack(pack(trail,state,data,result.value,true),data,open)
  assert.ok(back)
  assert.equal(back.state.world,undefined)
  assert.equal(back.state.door,undefined)
})
test('旧版存档迁移后可继续',()=>{
  const slots=structuredClone(data.scenes[0].slots)
  slots[0].triggers={};slots[2].triggers={}
  const old={chapter:6,player:{x:30,y:28},slots,yan:[],away:false,team:[1],moralityChange:3,
    hero:{...data.people[0],level:9,exp:2300,attack:60},hu:{level:16,attack:111},bag:[[144,1],[11,2]]}
  const store=memory({[legacyKey]:JSON.stringify(old)})
  const state=loadSave(store,data,replayVisits)
  assert.equal(state.chapter,6)
  assert.deepEqual(state.player,{x:30,y:28})
  assert.equal(person(state,data,0).level,9)
  assert.equal(person(state,data,0).morality,53)
  assert.equal(person(state,data,1).attack,111)
  assert.deepEqual(person(state,data,1).skills,[[67,900]])
  assert.equal(state.bag.get(135),1)
  assert.equal(state.bag.get(11),12)
  assert.equal(state.bag.get(144),1)
  assert.equal(slotsOf(state,data,24)[8].triggers.空格,34)
  assert.equal(slotsOf(state,data)[2].triggers.空格,undefined)
  store.setItem(saveKey,serialize(state,data))
  assert.deepEqual(loadSave(store,data,replayVisits).bag,state.bag)
  clearSave(store)
  assert.equal(store.map.size,0)
})
test('更新后回到同一句对白，脚本变化时退回存档',()=>{
  // Stop at every point of the ambush and of the last visit, then compare the endings.
  const cases=[[()=>at(50,20,19),{event:20,slot:0}],[()=>{const s=withHu();replayVisits(s,data,5);return s},{event:33,slot:8,visit:5}]]
  for(const [make,where] of cases) for(let stop=1;;stop++){
    const open=(state,t)=>t.visit===undefined?event(state,t.event,t.slot):openVisit(state,data,t.visit)
    const state=make()
    visit(state,state.scene)
    if(state.team.includes(1)) visit(state,50)
    const trail={...where,before:serialize(state,data),answers:[]}
    const script=open(state,trail)
    let result,answer
    for(let i=0;i<stop;i++){
      trail.answers.push(answer??null)
      result=script.next(answer)
      if(result.done) break
      answer=['ask','battle'].includes(result.value.type)?true:undefined
    }
    if(result.done){assert.ok(stop>5);break}
    // A battle changes numbers that the answers alone cannot reproduce.
    person(state,data,0).exp=1234
    const text=pack(trail,state,data,result.value,true)
    const back=unpack(text,data,open)
    assert.deepEqual(back.command,result.value)
    assert.equal(back.won,true)
    for(let n=script.next(answer);!n.done;) n=script.next(true)
    for(let n=back.script.next(answer);!n.done;) n=back.script.next(true)
    assert.equal(serialize(back.state,data),serialize(state,data))
    const changed={...data,events:{...data.events,[where.event]:[[1,999,0],[7]]}}
    assert.equal(unpack(text,changed,(s,t)=>run({state:s,data:changed,scene:s.scene,slot:t.slot},t.event)),undefined)
  }
})
test('地点规则标准答案表',()=>{
  const sceneEntry=n=>({kind:'scene',scene:n})
  const closed=text=>({kind:'closed',text})
  const visitEntry={kind:'visit'}
  const unopened=closed('此处尚未开放')
  const to=n=>closed('此刻应前往'+data.scenes[n].name)
  const chapter=n=>()=>{const s=withHu();replayVisits(s,data,n);return s}
  const talked=()=>{
    const s=newGame()
    play(event(s,1,0))
    return s
  }
  const withManual=()=>{
    const s=talked()
    s.scene=50
    play(event(s,20,0))
    play(event(s,22,2))
    return s
  }
  const rows=[
    {name:'新游戏',make:()=>newGame(),
     entries:{0:sceneEntry(0),5:to(0),24:to(0),49:to(0),50:to(0),1:unopened,64:unopened},target:0,trips:[0]},
    {name:'说过话',make:talked,
     entries:{0:sceneEntry(0),5:to(50),24:to(50),49:to(50),50:sceneEntry(50),1:unopened,64:unopened},target:50,trips:[50]},
    {name:'已得刀谱',make:withManual,
     entries:{0:sceneEntry(0),5:to(0),24:to(0),49:to(0),50:sceneEntry(50),1:unopened,64:unopened},target:0,trips:[0]},
    {name:'已还刀谱，婉拒同行',make:()=>{
       const s=withManual()
       s.scene=0
       play(event(s,10,0,{used:133}),()=>false)
       return s},
     entries:{0:sceneEntry(0),5:to(0),24:to(0),49:to(0),50:sceneEntry(50),1:unopened,64:unopened},target:0,trips:[0]},
    {name:'chapter 0',make:chapter(0),
     entries:{0:sceneEntry(0),5:to(50),24:to(50),49:to(50),50:visitEntry,1:unopened,64:unopened},target:50,trips:[]},
    {name:'chapter 1',make:chapter(1),
     entries:{0:sceneEntry(0),5:to(24),24:visitEntry,49:to(24),50:to(24),1:unopened,64:unopened},target:24,trips:[]},
    {name:'chapter 2',make:chapter(2),
     entries:{0:sceneEntry(0),5:to(49),24:to(49),49:visitEntry,50:to(49),1:unopened,64:unopened},target:49,trips:[]},
    {name:'chapter 3',make:chapter(3),
     entries:{0:sceneEntry(0),5:to(49),24:to(49),49:visitEntry,50:to(49),1:unopened,64:unopened},target:49,trips:[]},
    {name:'chapter 4',make:chapter(4),
     entries:{0:sceneEntry(0),5:to(24),24:visitEntry,49:to(24),50:to(24),1:unopened,64:unopened},target:24,trips:[]},
    {name:'chapter 5',make:chapter(5),
     entries:{0:sceneEntry(0),5:to(24),24:visitEntry,49:to(24),50:to(24),1:unopened,64:unopened},target:24,trips:[]},
    {name:'chapter 4，去掉 137',make:()=>{const s=withHu();replayVisits(s,data,4);s.bag.delete(137);return s},
     entries:{0:sceneEntry(0),5:to(24),24:closed('还缺'+data.items[137].name),49:to(24),50:to(24),1:unopened,64:unopened},target:24,trips:[]},
    {name:'chapter 6',make:chapter(6),
     entries:{0:sceneEntry(0),5:sceneEntry(5),24:to(5),49:to(5),50:to(5),1:unopened,64:unopened},target:5,trips:[5]},
    {name:'chapter 6，有 145',make:()=>{const s=withHu();replayVisits(s,data,6);s.bag.set(145,1);return s},
     entries:{0:sceneEntry(0),5:sceneEntry(5),24:to(64),49:to(64),50:to(64),1:unopened,64:sceneEntry(64)},target:64,trips:[64]},
    {name:'chapter 6，有 145，胡斐已离队',make:()=>{
       const s=withHu();replayVisits(s,data,6);s.bag.set(145,1);play(event(s,950,0));return s},
     entries:{0:sceneEntry(0),5:to(64),24:to(64),49:to(64),50:to(64),1:unopened,64:sceneEntry(64)},target:64,trips:[64]},
  ]
  for(const row of rows){
    for(const [sceneText,expected] of Object.entries(row.entries))
      assert.deepEqual(enter(row.make(),data,+sceneText),expected,row.name+' 进入场景 '+sceneText)
    assert.equal(target(row.make(),data),row.target,row.name+' 的 target')
    // On the main map the result must not depend on the last scene left.
    for(const lastScene of [0,50]){
      const s=row.make()
      s.world={x:84,y:93}
      s.scene=lastScene
      assert.deepEqual(trips(s,data).map(t=>t.scene),row.trips,row.name+' 在大地图上（最后场景 '+lastScene+'）的 trips')
    }
  }
})
test('不在大地图上时场景 50 和 5 仍只能回胡斐居',()=>{
  for(const scene of [50,5])
    assert.deepEqual(trips(at(scene,20,19),data).map(t=>t.scene),[0])
})
test('cellFrom 标准答案表',()=>{
  const center={x:84,y:93}
  const cases=[[[0,0],{x:84,y:93}],[[0,-8],{x:84,y:93}],[[18,-17],{x:84,y:92}],[[18,1],{x:85,y:93}], [[-18,1],{x:84,y:94}], [[-18,-17],{x:83,y:93}], [[0,10],{x:85,y:94}], [[0,-26],{x:83,y:92}], [[-100,120],{x:88,y:103}]]
  for(const [[dx,dy],expected] of cases) assert.deepEqual(cellFrom(center,dx,dy),expected,`dx=${dx} dy=${dy}`)
})
test('visibleRows 格子总数',()=>{
  const cases=[
    [{x:84,y:93},{width:275,height:458},1058], [{x:84,y:93},{width:1097,height:571},3188],
    [{x:60,y:48},{width:275,height:458},1058], [{x:60,y:48},{width:1097,height:571},3188],
    [{x:10,y:10},{width:275,height:458},859], [{x:10,y:10},{width:1097,height:571},2016],
    [{x:470,y:470},{width:275,height:458},569], [{x:470,y:470},{width:1097,height:571},1266],
  ]
  for(const [center,view,expected] of cases){
    let count=0,lastV=-Infinity
    for(const {v,row} of visibleRows(center,view)){
      assert.ok(v>lastV); lastV=v
      assert.ok(row.length>0)
      for(let i=1;i<row.length;i++) assert.ok(row[i].x>row[i-1].x)
      count+=row.length
    }
    assert.equal(count,expected,`中心 ${center.x},${center.y} 尺寸 ${view.width}x${view.height}`)
  }
})
test('visibleRows 不漏画：屏幕内贴图所在格都在其中',()=>{
  const atlas=JSON.parse(readFileSync(new URL('./content/world/atlas.json',import.meta.url)))
  const cases=[
    [{x:84,y:93},{width:275,height:458}], [{x:84,y:93},{width:1097,height:571}],
    [{x:60,y:48},{width:275,height:458}], [{x:60,y:48},{width:1097,height:571}],
    [{x:10,y:10},{width:275,height:458}], [{x:10,y:10},{width:1097,height:571}],
    [{x:470,y:470},{width:275,height:458}], [{x:470,y:470},{width:1097,height:571}],
  ]
  for(const [center,view] of cases){
    const seen=new Set()
    for(const {row} of visibleRows(center,view)) for(const p of row) seen.add(p.y*480+p.x)
    for(const plane of [world.earth,world.surface,world.building]){
      for(let y=0;y<480;y++) for(let x=0;x<480;x++){
        const tile=plane[y*480+x]
        if(!tile) continue
        const [, , w, h, xoff, yoff]=atlas.tiles[tile-1]
        // Coordinates relative to the canvas centre, which is the player's anchor.
        const left=18*(x-center.x-(y-center.y))-xoff, right=left+w
        const top=9*((x-center.x)+(y-center.y))-yoff, bottom=top+h
        if(left<view.width/2&&right>-view.width/2&&top<view.height/2&&bottom>-view.height/2)
          assert.ok(seen.has(y*480+x),`中心 ${center.x},${center.y} ${view.width}x${view.height} 漏掉 ${x},${y}`)
      }
    }
  }
})
test('走进场景再离开，回到原来那格；直达后离开，站在门前格',()=>{
  const state=withHu()
  stepOut(state,data,world)
  assert.deepEqual(state.world,{x:84,y:93})
  assert.deepEqual(state.player,data.scenes[0].entry)
  assert.ok(!isExit(state,data,state.player))
  // Approach the cave from another side than its doorstep.
  const side={x:63,y:51}
  state.world={...side}
  stepIn(state,data,5)
  assert.equal(state.world,undefined)
  assert.equal(state.scene,5)
  assert.deepEqual(state.player,data.scenes[5].entry)
  assert.ok(state.visited.includes(5))
  const back=deserialize(serialize(state,data),data)
  stepOut(back,data,world)
  assert.deepEqual(back.world,side)
  assert.equal(back.door,undefined)
  travelTo(state,{label:'',scene:50,at:{x:20,y:19}})
  assert.equal(state.door,undefined)
  assert.deepEqual(state.player,{x:20,y:19})
  stepOut(state,data,world)
  assert.deepEqual(state.world,{x:396,y:374})
})
test('山洞门口：剧情完成前关闭，完成后进入',()=>{
  for(const chapter of [0,6]){
    const state=withHu()
    replayVisits(state,data,chapter)
    stepOut(state,data,world)
    const path=worldRoute(world,data,state.world,data.scenes[5].gates[0])
    const p={...state.world}
    for(const d of path){p.x+=directions[d][0];p.y+=directions[d][1]}
    assert.equal(gateAt(data,p),5)
    assert.equal(enter(state,data,5).kind,chapter?'scene':'closed')
  }
})
test('战败清空大地图位置；大地图打不开时留在场景内且不丢位置',()=>{
  const state=withHu()
  stepOut(state,data,world)
  state.world={x:100,y:100}
  const lost=deserialize(serialize(state,data),data)
  goHome(lost)
  assert.equal(lost.world,undefined)
  assert.equal(lost.door,undefined)
  assert.deepEqual([lost.scene,lost.player],[0,{x:24,y:20}])
  shelter(state,data)
  assert.equal(state.world,undefined)
  assert.deepEqual(state.player,data.scenes[0].entry)
  stepOut(state,data,world)
  assert.deepEqual(state.world,{x:100,y:100})
})
test('三个步行场景走出去都站得住，不在水里',()=>{
  for(const scene of [0,5,50]){
    const state=at(scene,20,20)
    stepOut(state,data,world)
    assert.ok(canStand(world,state.world)&&!isWater(world,state.world))
  }
})
test('方向箭头与屏幕方向一致',()=>{
  const o={x:100,y:100}
  for(const [x,y,arrow] of [[10,0,'↘'],[0,10,'↙'],[-10,0,'↖'],[0,-10,'↗'],[10,-10,'→'],[-10,10,'←'],[10,10,'↓'],[-10,-10,'↑'],[0,0,'']])
    assert.equal(bearing(o,{x:100+x,y:100+y}),arrow,x+','+y)
})
test('minimapPoint 换算：原点与两端',()=>{
  const view={width:1200,height:593}
  assert.deepEqual(minimapPoint({x:0,y:0},view),{x:600,y:0})
  const east=minimapPoint({x:479,y:0},view)
  assert.ok(Math.abs(east.x-1200)<2,`x=${east.x}`)
  assert.ok(Math.abs(east.y-299.5)<1,`y=${east.y}`)
  // 胡斐居与药王庄都在底图中部偏上、下。
  assert.ok(minimapPoint({x:85,y:93},view).y<minimapPoint({x:323,y:317},view).y)
})
test('warpTo 只移动到门前格，不进场景',()=>{
  const state=newGame()
  assert.equal(warpTo(state,data,world,50),true)
  assert.deepEqual(state.world,{x:396,y:374})
  assert.equal(state.scene,0)
  assert.equal(state.door,undefined)
  const before={...state.world}
  assert.equal(warpTo(state,data,world,4),false)
  assert.deepEqual(state.world,before)
})
test('imagePaths 包含全部 200 张物品图标且文件都存在',()=>{
  const root=new URL('../',import.meta.url)
  const icons=imagePaths(data,playable).filter(p=>/^sprites\/MMAP\/(35\d\d|36\d\d|3700)\.png$/.test(p))
  assert.equal(icons.length,200)
  for(let i=3501;i<=3700;i++) assert.ok(icons.includes(`sprites/MMAP/${i}.png`),i)
  for(const path of icons) assert.ok(existsSync(new URL(path,root)),path)
})
test('可玩内容引用的战斗、图片都已登记',()=>{
  const root=new URL('../',import.meta.url)
  for(const path of imagePaths(data,playable)) assert.ok(existsSync(new URL(path,root)),path)
  // Every battle that a playable scene can start directly must be packaged.
  const events=[20,2,5,6,...visits.map(v=>v.event),...data.scenes[5].slots.flatMap(s=>Object.values(s.triggers))]
  for(const id of events) for(const [op,war] of data.events[id]) if(op===6) assert.ok(playable.wars.includes(war),'战斗 '+war)
})

// ---- 09a 物品与队伍规则 ----
test('数据：物品为对象，人物带新字段与装备栏',()=>{
  assert.deepEqual(data.items[84],{name:'胡家刀法',desc:'胡一刀家傳之刀譜',type:2,equip:-1,skill:67,only:-1,
    exp:70,nature:2,change:-1,add:{knife:4},need:{knife:20,aptitude:30}})
  assert.deepEqual(data.items[91].need,{aptitude:-45})
  assert.deepEqual(data.items[40].need,{attack:30,max_inner:30})
  assert.deepEqual(data.items[116],{name:'冷月寶刀',desc:'刀客適用',type:1,equip:0,skill:-1,only:-1,exp:0,
    nature:2,change:0,add:{attack:9},need:{attack:40,knife:40}})
  assert.equal(data.items[34].type,3)
  const hero=data.people[0]
  assert.deepEqual([hero.medical,hero.antidote,hero.anti_poison,hero.fist,hero.sword,hero.knife,
    hero.special_weapon,hero.hidden_weapon,hero.wugong_common,hero.poison_attack,hero.double_strike],
    [22,22,22,21,21,21,21,21,0,0,0])
  assert.deepEqual([hero.weapon,hero.armor,hero.train_item],[-1,-1,-1])
})
test('能否使用：标准答案表（初始数值）',()=>{
  const state=withHu()
  const cases=[
    [84,0,undefined],[84,1,undefined],
    [116,0,/攻击/],[116,1,undefined],
    [115,0,undefined],[115,1,undefined],[118,0,undefined],[118,1,undefined],
    [113,0,undefined],[113,1,/御剑/],
    [120,0,undefined],[120,1,undefined],
    [91,0,/资质/],[91,1,/资质/],
    [79,0,/令狐沖/],[79,1,/令狐沖/],
  ]
  for(const [item,id,expected] of cases){
    const reason=refusal(state,data,id,item)
    if(expected===undefined) assert.equal(reason,undefined,data.items[item].name+' '+id)
    else assert.match(reason??'',expected,data.items[item].name+' '+id)
  }
  assert.ok(refusal(newGame(),data,2,115))
})
test('伤害：装备加成标准答案表',()=>{
  const armed=(id,weapon=-1,armor=-1)=>{
    const p=structuredClone(data.people[id])
    p.weapon=weapon;p.armor=armor
    return arm(p,data.skills,data.items)
  }
  const hero=()=>{const h=armed(0);h.defense=10;return h}
  const cases=[
    [armed(1),hero(),52],[armed(1,116),hero(),58],
    [armed(1),armed(0,-1,123),42],[armed(1,116),armed(0,-1,120),18],
  ]
  // The last two cases need the hero's defense set to 10 as well.
  for(const [attacker,defender,expected] of cases){
    defender.defense=10
    assert.equal(damage(attacker,defender,1,()=>.5),expected)
  }
  assert.deepEqual(arm(structuredClone(data.people[1]),data.skills).gear,{attack:0,defense:0,lightness:0})
  assert.deepEqual(armed(1,116).gear,{attack:9,defense:0,lightness:0})
  const a=armed(0),b=armed(1)
  a.gear.lightness=80
  assert.equal(firstStrike(a,b),a)
  a.gear.lightness=48
  assert.equal(firstStrike(a,b),a)
})
test('吃药：千年人蔘与小還丹，药品可给胡斐吃',()=>{
  const state=newGame()
  give(state,34,1)
  assert.deepEqual(take(state,data,0,34),{max_life:50,max_inner:50})
  assert.deepEqual([person(state,data,0).life,person(state,data,0).max_life,
    person(state,data,0).inner,person(state,data,0).max_inner],[32,82,25,75])
  assert.equal(state.bag.get(34),undefined)
  const hurt=newGame()
  person(hurt,data,0).life=10
  give(hurt,3,1)
  assert.deepEqual(take(hurt,data,0,3),{life:22})
  assert.equal(person(hurt,data,0).life,32)
  const full=newGame()
  give(full,3,1)
  assert.deepEqual(take(full,data,0,3),{})
  assert.equal(full.bag.get(3),1)
  const wounded=newGame()
  person(wounded,data,0).life=10
  person(wounded,data,0).hurt=10
  give(wounded,3,1)
  assert.deepEqual(take(wounded,data,0,3),{life:22,hurt:-3})
  const hu=withHu()
  person(hu,data,1).life=10
  give(hu,3,1)
  assert.deepEqual(take(hu,data,1,3),{life:30})
  assert.equal(take(newGame(),data,2,3).life,undefined)
})
test('装备、转给别人、卸下：数值不变，栏位正确',()=>{
  const state=withHu()
  assert.equal(equip(state,data,1,116),false,'行囊里没有')
  for(const item of [115,116]) give(state,item,1)
  assert.equal(equip(state,data,1,116),true)
  assert.equal(person(state,data,1).weapon,116)
  assert.equal(person(state,data,1).attack,46)
  assert.equal(userOf(state,116),1)
  assert.equal(equip(state,data,0,116),false)
  assert.equal(person(state,data,0).weapon,-1)
  // 115 goes to the hero, then to Hu Fei; the hero's slot clears.
  assert.equal(equip(state,data,0,115),true)
  assert.equal(equip(state,data,1,115),true)
  assert.equal(person(state,data,0).weapon,-1)
  assert.equal(person(state,data,1).weapon,115)
  assert.equal(person(state,data,0).attack,25)
  assert.equal(person(state,data,1).attack,46)
  assert.equal(unequip(state,data,1,'weapon'),true)
  assert.equal(person(state,data,1).weapon,-1)
  assert.equal(userOf(state,115),undefined)
  assert.equal(equip(state,data,2,115),false)
  assert.equal(unequip(state,data,2,'weapon'),false)
})
test('修炼：胡家刀法标准答案',()=>{
  const state=newGame()
  person(state,data,0).train_points=1000
  person(state,data,0).train_item=84
  assert.equal(train(state,data,0),2)
  assert.equal(person(state,data,0).train_points,440)
  assert.deepEqual(person(state,data,0).skills,[[1,0],[67,100]])
  assert.equal(person(state,data,0).knife,29)
  assert.equal(trainNeed(state,data,0),560)
  const hu=withHu()
  person(hu,data,1).train_item=84
  assert.equal(trainNeed(hu,data,1),280)
  // Equipping a manual trains immediately.
  const equipped=newGame()
  person(equipped,data,0).train_points=1000
  give(equipped,84,1)
  assert.equal(equip(equipped,data,0,84),true)
  assert.equal(person(equipped,data,0).train_points,440)
  assert.equal(person(equipped,data,0).train_item,84)
})
test('修炼：非武功秘籍到顶停手，change 为 2 时改内力性质',()=>{
  const state=newGame()
  person(state,data,0).aptitude=40
  person(state,data,0).train_points=10000
  person(state,data,0).train_item=91
  assert.equal(train(state,data,0),1)
  assert.equal(person(state,data,0).double_strike,1)
  assert.equal(person(state,data,0).train_points,9750)
  assert.equal(trainNeed(state,data,0),undefined)
  const change=newGame()
  person(change,data,0).inner_nature=0
  person(change,data,0).train_points=2000
  give(change,41,1)
  assert.equal(equip(change,data,0,41),true)
  assert.equal(person(change,data,0).inner_nature,2)
  assert.equal(person(change,data,0).max_inner,45)
  assert.equal(person(change,data,0).inner,45)
  assert.equal(trainNeed(newGame(),data,0),undefined)
})
test('升级后超过 100 的数值：秘籍和脚本加成不会拉低',()=>{
  const state=withHu(),hu=person(state,data,1)
  Object.assign(hu,{attack:181,defense:172,lightness:98,train_item:93,train_points:1000})
  assert.equal(train(state,data,1),1)
  assert.deepEqual([hu.attack,hu.defense,hu.lightness],[181,172,100])
  play(run({state,data:{...data,events:{1:[[47,1,10],[45,1,10]]}},scene:0,slot:0},1))
  assert.deepEqual([hu.attack,hu.lightness],[181,100])
})
test('受伤而生命已满时也能服药，武功已满十种时不白耗修炼点数',()=>{
  const state=newGame(),hero=person(state,data,0)
  hero.hurt=10
  give(state,3,1)
  assert.deepEqual(take(state,data,0,3),{hurt:-3})
  Object.assign(hero,{skills:Array.from({length:10},(_,i)=>[i+1,0]),train_item:84,train_points:1000})
  assert.equal(train(state,data,0),0)
  assert.equal(hero.train_points,1000)
})
test('葵花寶典与辟邪劍譜装备后性别变为 2',()=>{
  for(const item of [93,78]){
    const state=newGame()
    give(state,item,1)
    assert.equal(equip(state,data,0,item),true,data.items[item].name)
    assert.equal(person(state,data,0).sex,2)
  }
})
test('离队：mayLeave、leave 清栏位保留状态',()=>{
  assert.match(mayLeave(newGame(),1)??'',/阎基/)
  const ready=newGame()
  ready.chapter=6
  assert.equal(mayLeave(ready,1),undefined)
  assert.equal(mayLeave(ready,26),'他自有去处')
  ready.world={x:84,y:93}
  assert.equal(mayLeave(ready,2),'先到屋里再道别')
  const state=withHu()
  person(state,data,1).weapon=116
  person(state,data,1).level=12
  leave(state,1)
  assert.deepEqual(state.team,[])
  assert.deepEqual([person(state,data,1).weapon,person(state,data,1).armor,person(state,data,1).train_item],[-1,-1,-1])
  assert.equal(person(state,data,1).level,12)
})
test('事件 950 离队后状态符合第 3 节表格，951 归队保留武功',()=>{
  const state=withHu()
  state.chapter=6
  person(state,data,1).weapon=116
  person(state,data,1).skills=[[67,900],[1,50]]
  play(event(state,950,0))
  assert.deepEqual(state.team,[])
  assert.equal(person(state,data,1).weapon,-1)
  assert.deepEqual(person(state,data,1).skills,[[67,900],[1,50]])
  assert.equal(slotsOf(state,data)[0].triggers.空格,951)
  assert.equal(target(state,data),0)
  assert.deepEqual(trips(state,data),[])
  assert.deepEqual(enter(state,data,5),{kind:'closed',text:'此刻应前往胡斐居'})
  assert.deepEqual(enter(state,data,50),{kind:'closed',text:'此刻应前往胡斐居'})
  assert.equal(hint(state,data).title,'胡斐在家中等候')
  state.bag.set(145,1)
  assert.equal(target(state,data),64)
  assert.deepEqual(enter(state,data,5),{kind:'closed',text:'此刻应前往南賢居'})
  assert.deepEqual(enter(state,data,50),{kind:'closed',text:'此刻应前往南賢居'})
  assert.deepEqual(hint(state,data),{title:'已得《飛狐外傳》《雪山飛狐》',text:'去南賢居打听其余天书的下落'})
  play(event(state,951,0))
  assert.deepEqual(state.team,[1])
  assert.deepEqual(person(state,data,1).skills,[[67,900],[1,50]])
})
const twoBooks=()=>{const s=withHu();replayVisits(s,data,6);s.bag.set(145,1);return s}
test('views 的键与 playable.json 的 scenes 完全相同',()=>{
  assert.deepEqual(Object.keys(views).map(Number).sort((a,b)=>a-b),[...playable.scenes].sort((a,b)=>a-b))
})
test('事件 821 开放世界：98 个场景，不含 75、80',()=>{
  const state=twoBooks()
  state.scene=64
  play(event(state,821,0))
  assert.equal(state.opened.length,98)
  assert.ok(!state.opened.includes(75)&&!state.opened.includes(80))
  for(const scene of [5,24,49,50,64]) assert.deepEqual(enter(state,data,scene),{kind:'scene',scene})
  assert.deepEqual(enter(state,data,1),{kind:'closed',text:'此处尚未开放'})
  // 11b: once the world is open, target() follows the 鴛鴦刀 chain.
  assert.equal(target(state,data),59)
  play(event(state,950,0))
  assert.deepEqual(state.team,[])
  for(const scene of [5,24,49,50,64]) assert.deepEqual(enter(state,data,scene),{kind:'scene',scene})
})
test('操作码 39 先开放 75 后运行 821：99 个场景',()=>{
  const changed={...data,events:{...data.events,999:[[39,75],[7]]}}
  const state=twoBooks()
  state.scene=64
  play(run({state,data:changed,scene:64,slot:0},999))
  play(event(state,821,0))
  assert.equal(state.opened.length,99)
  assert.ok(state.opened.includes(75)&&!state.opened.includes(80))
})
test('南賢居入口 (26,49) 寻路到南賢 (19,22) 的邻格',()=>{
  const state=at(64,26,49)
  const path=route(state.player,{x:19,y:22},p=>canMove(state,data,p))
  assert.ok(path.length>0)
  let p={...state.player}
  for(const d of path) p={x:p.x+directions[d][0],y:p.y+directions[d][1]}
  assert.equal(Math.abs(p.x-19)+Math.abs(p.y-22),1)
})
test('南賢居：对话前柜子只有训话，对话后得罗盘与品德镜',()=>{
  const state=twoBooks()
  state.scene=64
  const bagBefore=[...state.bag]
  assert.deepEqual(lines(play(event(state,823,1))),[2701])
  assert.deepEqual([...state.bag],bagBefore)
  play(event(state,821,0))
  assert.equal(slotsOf(state,data,64)[1].triggers.空格,824)
  assert.equal(slotsOf(state,data,64)[2].triggers.空格,825)
  play(event(state,824,1))
  assert.equal(state.bag.get(182),1)
  assert.ok(play(event(state,825,2)).some(c=>c.type==='note'&&c.text.includes('品德')))
})
test('智慧果在南賢处消耗 1 个并给出提示，触发 701 变 702',()=>{
  const state=twoBooks()
  state.scene=64
  state.bag.set(186,2)
  play(event(state,821,0))
  assert.equal(slotsOf(state,data,64)[0].triggers.物品,701)
  const log=play(event(state,701,0,{used:186}))
  assert.equal(state.bag.get(186),1)
  assert.ok(lines(log).includes(2601))
  assert.equal(slotsOf(state,data,64)[0].triggers.物品,702)
})
test('重访苗人鳳居柜子得藏宝图与智慧果 ×2',()=>{
  const state=withHu()
  replayVisits(state,data,6)
  state.scene=24
  play(event(state,slotsOf(state,data,24)[10].triggers.空格,10))
  assert.equal(state.bag.get(175),1)
  assert.equal(state.bag.get(186),2)
})
test('药王莊没拿蓝花踏上 (29,43) 昏倒醒在 (30,49)，先拿花则平安',()=>{
  const state=withHu()
  replayVisits(state,data,6)
  state.scene=49
  state.player={x:29,y:43}
  const log=play(event(state,37,1))
  assert.deepEqual(state.player,{x:30,y:49})
  assert.deepEqual(lines(log),[139,140])
  const withFlower=withHu()
  replayVisits(withFlower,data,6)
  withFlower.scene=49
  withFlower.player={x:29,y:43}
  withFlower.bag.set(173,1)
  play(event(withFlower,37,1))
  assert.deepEqual(withFlower.player,{x:29,y:43})
  assert.equal(slotsOf(withFlower,data,49)[1].triggers.路过,undefined)
})
test('程灵素答应入队：品德 60 变 61，team 为 [1,2]，离队后可归队',()=>{
  const state=withHu()
  replayVisits(state,data,6)
  state.scene=49
  person(state,data,0).morality=60
  play(event(state,42,2))
  assert.deepEqual(state.team,[1,2])
  assert.equal(person(state,data,0).morality,61)
  play(event(state,952,2))
  assert.deepEqual(state.team,[1])
  assert.equal(slotsOf(state,data,49)[2].triggers.空格,953)
  play(event(state,953,2))
  assert.deepEqual(state.team,[1,2])
})
test('两本书完成到程灵素入队：真实寻路到南賢、开放、拿花、邀请',()=>{
  const state=twoBooks()
  // From Hu Fei's home gate on the main map to Nanxian's gate.
  const path=worldRoute(world,data,{x:84,y:93},data.scenes[64].gates[0])
  assert.ok(path.length>0)
  let p={x:84,y:93}
  for(const d of path) p={x:p.x+directions[d][0],y:p.y+directions[d][1]}
  assert.ok(data.scenes[64].gates.some(g=>g.x===p.x&&g.y===p.y))
  assert.deepEqual(enter(state,data,64),{kind:'scene',scene:64})
  state.scene=64
  play(event(state,821,0))
  assert.equal(state.opened.length,98)
  assert.deepEqual(enter(state,data,49),{kind:'scene',scene:49})
  state.scene=49
  play(event(state,36,0))
  assert.equal(state.bag.get(173),1)
  person(state,data,0).morality=60
  play(event(state,42,2))
  assert.deepEqual(state.team,[1,2])
  assert.equal(person(state,data,0).morality,61)
})
test('旧存档持有两本书、没去过南賢居：往返后可直接去南賢居',()=>{
  const raw=JSON.parse(serialize(twoBooks(),data))
  delete raw.opened
  const back=deserialize(JSON.stringify(raw),data)
  assert.deepEqual(back.opened,[])
  assert.equal(target(back,data),64)
  assert.deepEqual(enter(back,data,64),{kind:'scene',scene:64})
  assert.deepEqual(trips(back,data).map(t=>[t.label,t.scene]),[['去南賢居',64]])
})
test('程灵素在 fighters 里，战斗图片已登记且文件存在',()=>{
  assert.ok(playable.fighters.includes(2))
  const paths=imagePaths(data,playable).filter(p=>p.startsWith('sprites/FIGHT002/'))
  assert.ok(paths.length>0)
  for(const path of paths) assert.ok(existsSync(new URL('../'+path,import.meta.url)),path)
})
const openedState=()=>{
  const s=twoBooks()
  s.scene=64
  play(event(s,821,0))
  return s
}
test('blades() 标准答案表',()=>{
  const make=()=>{
    const s=newGame()
    s.scene=79
    return s
  }
  const inserted=(s,slot)=>{delete slotsOf(s,data,79)[slot].triggers.物品}
  assert.equal(blades(make(),data),59,'两把刀都没有')
  {const s=make();give(s,187,1);assert.equal(blades(s,data),5,'只有鴛刀')}
  {const s=make();give(s,188,1);assert.equal(blades(s,data),59,'只有鴦刀')}
  {const s=make();give(s,187,1);give(s,188,1);assert.equal(blades(s,data),79,'两把都有')}
  {const s=make();inserted(s,0);assert.equal(blades(s,data),5,'鴛刀已插入，没有鴦刀')}
  {const s=make();inserted(s,1);give(s,187,1);assert.equal(blades(s,data),79,'鴦刀已插入，行囊里有鴛刀')}
  {const s=make();inserted(s,0);inserted(s,1);assert.equal(blades(s,data),79,'门已开，书未取')}
  {const s=make();give(s,157,1);assert.equal(blades(s,data),undefined,'已得书')}
  {const s=make();delete slotsOf(s,data,79)[2].triggers.空格;assert.equal(blades(s,data),undefined,'宝箱已取')}
})
test('世界开放后 target() 与 hint() 跟随鴛鴦刀',()=>{
  const s=openedState()
  assert.equal(target(s,data),59)
  s.world={x:84,y:93}
  assert.deepEqual(trips(s,data).map(t=>t.scene),[59])
  delete s.world
  assert.deepEqual(hint(s,data),{title:'寻找鴛鴦刀 · 已得 2 本天书',text:'鴛刀据说在田伯光居'})
  s.scene=59
  assert.deepEqual(hint(s,data),{title:'寻找鴛鴦刀 · 已得 2 本天书',text:'木箱在（14, 32）'})
  give(s,187,1)
  assert.equal(target(s,data),5)
  assert.deepEqual(hint(s,data),{title:'寻找鴛鴦刀 · 已得 2 本天书',text:'鴦刀在雪山山洞的密室'})
  s.scene=5
  assert.deepEqual(hint(s,data),{title:'寻找鴛鴦刀 · 已得 2 本天书',text:'密室第三只宝箱（19, 14）'})
  give(s,188,1)
  assert.equal(target(s,data),79)
  assert.deepEqual(hint(s,data),{title:'已得《雪山飛狐》',text:'密室中还有四只宝箱，取完可回胡斐居'})
  s.scene=79
  assert.deepEqual(hint(s,data),{title:'寻找鴛鴦刀 · 已得 2 本天书',text:'石门未开：刀孔在（25, 39）和（22, 39）'})
  s.tiles[79]={'1,23,39':0,'1,24,39':0}
  assert.deepEqual(hint(s,data),{title:'寻找鴛鴦刀 · 已得 2 本天书',text:'内洞宝箱（21, 12）'})
  s.scene=0
  assert.deepEqual(hint(s,data),{title:'寻找鴛鴦刀 · 已得 2 本天书',text:'带两把刀去北方的山洞'})
  give(s,157,1)
  assert.equal(target(s,data),undefined)
  assert.deepEqual(hint(s,data),{title:'已得 3 本天书',text:''})
})
test('田伯光居与山洞真实寻路步数',()=>{
  const state=Object.assign(newGame(),{scene:59,player:{x:24,y:43}})
  assert.equal(route(state.player,slotsOf(state,data,59)[1],p=>canMove(state,data,p),1).length,20)
  assert.equal(route(state.player,slotsOf(state,data,59)[0],p=>canMove(state,data,p),1).length,34)
  const cave=Object.assign(newGame(),{scene:79,player:{...data.scenes[79].entry}})
  const before=[0,1,4,5].map(slot=>route(cave.player,slotsOf(cave,data,79)[slot],p=>canMove(cave,data,p),1).length)
  assert.deepEqual(before,[11,8,10,31])
  for(const slot of [2,3,6]) assert.equal(route(cave.player,slotsOf(cave,data,79)[slot],p=>canMove(cave,data,p),1).length,0,'开门前 '+slot)
  cave.tiles[79]={'1,23,39':0,'1,24,39':0}
  assert.deepEqual([2,3,6].map(slot=>route(cave.player,slotsOf(cave,data,79)[slot],p=>canMove(cave,data,p),1).length),[54,49,47])
})
test('两种插刀顺序都开门，行囊里没有 187、188，存档往返后能继续',()=>{
  for(const first of [187,188]){
    const second=first===187?188:187
    const state=newGame()
    state.scene=79
    give(state,187,1);give(state,188,1)
    const firstEvent=first===187?647:649,secondEvent=first===187?650:648
    const firstSlot=first===187?0:1,secondSlot=first===187?1:0
    play(event(state,firstEvent,firstSlot,{used:first}))
    assert.equal(state.bag.has(first),false)
    // The first hole's triggers are cleared; the other hole's trigger advances by one.
    assert.equal(slotsOf(state,data,79)[firstSlot].triggers.物品,undefined)
    assert.equal(slotsOf(state,data,79)[secondSlot].triggers.物品,secondEvent)
    assert.equal(state.tiles[79],undefined)
    // Only one blade inserted: a save/load round trip keeps the state.
    const back=deserialize(serialize(state,data),data)
    assert.equal(blades(back,data),79)
    assert.equal(slotsOf(back,data,79)[firstSlot].triggers.物品,undefined)
    assert.equal(slotsOf(back,data,79)[secondSlot].triggers.物品,secondEvent)
    play(event(back,secondEvent,secondSlot,{used:second}))
    assert.equal(back.bag.has(187),false)
    assert.equal(back.bag.has(188),false)
    assert.deepEqual(back.tiles[79],{'1,23,39':0,'1,24,39':0})
    assert.equal(slotsOf(back,data,79)[0].triggers.物品,undefined)
    assert.equal(slotsOf(back,data,79)[1].triggers.物品,undefined)
  }
})
test('田伯光三种结果：同行、拒绝后战斗、队伍满员，战败 yield defeat',()=>{
  const joined=newGame();joined.scene=59;joined.team=[1]
  play(event(joined,304,0),()=>true)
  assert.deepEqual(joined.team,[1,29])
  assert.equal(person(joined,data,0).morality,44)
  assert.deepEqual(slotsOf(joined,data,59)[0].triggers,{})
  assert.equal(slotsOf(joined,data,59)[0].block,0)
  const won=newGame();won.scene=59;won.team=[1]
  const wonLog=play(event(won,304,0),v=>v.type==='battle'||v.about==='battle')
  assert.ok(wonLog.some(c=>c.type==='battle'&&c.war===53))
  assert.equal(slotsOf(won,data,59)[0].triggers.空格,305)
  assert.equal(person(won,data,0).fame,1)
  const declined=newGame();declined.scene=59;declined.team=[1]
  const declinedLog=play(event(declined,304,0),()=>false)
  assert.ok(!declinedLog.some(c=>c.type==='battle'))
  assert.equal(slotsOf(declined,data,59)[0].triggers.空格,306)
  const full=newGame();full.scene=59;full.team=[1,2,9,16,17]
  assert.ok(lines(play(event(full,304,0),()=>true)).includes(175))
  assert.deepEqual(full.team,[1,2,9,16,17])
  const lost=newGame();lost.scene=59;lost.team=[1]
  const lostLog=play(event(lost,304,0),v=>v.type==='ask'&&v.about==='battle')
  assert.ok(lostLog.some(c=>c.type==='defeat'))
  assert.deepEqual(lost.team,[1])
})
test('田伯光战斗 53 与人物 29 已登记，战斗图片文件存在',()=>{
  assert.ok(playable.wars.includes(53))
  assert.ok(playable.fighters.includes(29))
  const paths=imagePaths(data,playable).filter(p=>p.startsWith('sprites/FIGHT029/'))
  assert.ok(paths.length>0)
  for(const path of paths) assert.ok(existsSync(new URL('../'+path,import.meta.url)),path)
})
test('从 11a 结束状态：真实寻路取两把刀、插刀、拿《鴛鴦刀》',()=>{
  let state=openedState()
  assert.equal(target(state,data),59)
  state.scene=59
  state.player={...data.scenes[59].entry}
  assert.ok(reach(state,slotsOf(state,data,59)[1],1).ok)
  play(event(state,918,1))
  assert.deepEqual([state.bag.get(187),state.bag.get(105)],[1,5])
  assert.equal(blades(state,data),5)
  state.scene=5
  state.player={x:17,y:47}
  assert.ok(reach(state,{x:22,y:37}).seen.includes(0))
  play(event(state,49,0))
  play(event(state,51,7))
  assert.ok(reach(state,{x:20,y:22}).seen.includes(6))
  play(event(state,50,6))
  play(event(state,53,8,{used:135}))
  assert.ok(reach(state,slotsOf(state,data,5)[11],1).ok)
  play(event(state,56,11))
  assert.equal(state.bag.get(188),1)
  assert.equal(blades(state,data),79)
  state=deserialize(serialize(state,data),data)
  state.scene=79
  state.player={...data.scenes[79].entry}
  assert.ok(reach(state,slotsOf(state,data,79)[0],1).ok)
  play(event(state,647,0,{used:187}))
  assert.equal(state.bag.has(187),false)
  state=deserialize(serialize(state,data),data)
  assert.equal(blades(state,data),79)
  assert.equal(slotsOf(state,data,79)[1].triggers.物品,650)
  assert.ok(reach(state,slotsOf(state,data,79)[1],1).ok)
  play(event(state,650,1,{used:188}))
  assert.equal(state.bag.has(188),false)
  assert.deepEqual(state.tiles[79],{'1,23,39':0,'1,24,39':0})
  assert.ok(reach(state,slotsOf(state,data,79)[2],1).ok)
  play(event(state,651,2))
  assert.equal(state.bag.get(157),1)
  assert.equal(blades(state,data),undefined)
  assert.equal(target(state,data),undefined)
})
test('事件 951 队伍已满时出现对白 175，人数不变',()=>{
  const state=newGame()
  state.team=[2,9,16,17,25]
  const log=play(event(state,951,0))
  assert.ok(lines(log).includes(175))
  assert.deepEqual(state.team,[2,9,16,17,25])
})
test('farewell 表里每个事件都让对应的人离队',()=>{
  for(const [idText,eventId] of Object.entries(farewell)){
    const id=+idText
    assert.ok(data.events[eventId].some(([op,a])=>op===21&&a===id),'事件 '+eventId)
    const state=newGame()
    state.team=[id]
    play(event(state,eventId,0))
    assert.ok(!state.team.includes(id),'事件 '+eventId)
  }
})
test('操作码 32 拿走物品时清掉装备引用，数值不变',()=>{
  const state=withHu()
  give(state,116,1)
  equip(state,data,1,116)
  play(run({state,data:{...data,events:{1:[[32,116,-1]]}},scene:0,slot:0},1))
  assert.equal(state.bag.get(116),undefined)
  assert.equal(person(state,data,1).weapon,-1)
  assert.equal(person(state,data,1).attack,46)
})
test('finishVisit 只把 67 号武功设为 900，其余保留',()=>{
  const state=withHu()
  person(state,data,1).skills=[[67,200],[1,50]]
  state.chapter=4
  finishVisit(state,data)
  assert.equal(state.chapter,5)
  assert.deepEqual(person(state,data,1).skills,[[67,900],[1,50]])
  const fresh=withHu()
  person(fresh,data,1).skills=[[1,50]]
  fresh.chapter=4
  finishVisit(fresh,data)
  assert.deepEqual(person(fresh,data,1).skills,[[1,50],[67,900]])
})
test('旧存档缺新字段时补齐，往返后装备保留',()=>{
  const raw=JSON.parse(serialize(withHu(),data))
  for(const field of ['medical','antidote','anti_poison','fist','sword','knife','special_weapon',
    'hidden_weapon','wugong_common','poison_attack','double_strike','weapon','armor','train_item'])
    delete raw.people[1][field]
  const back=deserialize(JSON.stringify(raw),data)
  assert.equal(back.people[1].weapon,-1)
  assert.equal(person(back,data,1).knife,41)
  assert.equal(refusal(back,data,1,116),undefined)
  const state=withHu()
  give(state,116,1)
  equip(state,data,1,116)
  person(state,data,1).train_item=84
  const round=deserialize(serialize(state,data),data)
  assert.equal(person(round,data,1).weapon,116)
  assert.equal(person(round,data,1).train_item,84)
})

// ---- group battles ----

const seeded=seed=>()=>{
  seed=seed+0x6D2B79F5>>>0
  let t=Math.imul(seed^seed>>>15,1|seed)
  t=t+Math.imul(t^t>>>7,61|t)^t
  return ((t^t>>>14)>>>0)/4294967296
}
const fresh=p=>Object.assign(p,{life:p.max_life,inner:p.max_inner,stamina:100,hurt:0,poison:0})
/** A rested party as the story has it: the hero won the first match, then `chapter` visits. */
const party=(chapter,hu=true)=>{
  const state=newGame()
  settle(person(state,data,0),190,()=>.5)
  if(hu) join(state,data,1)
  replayVisits(state,data,chapter)
  for(const id of [0,...state.team]) fresh(person(state,data,id))
  return state
}
test('群战站位：所有人都站得住、走得通',()=>{
  const state=newGame()
  for(const id of [1,37,53,58,49]) join(state,data,id)
  data.wars.forEach((war,id)=>{
    assert.equal(war.enemies.length,war.enemyPlaces.length)
    const b=setup(state,data,id,war.forced?war.ours:[0,...state.team],seeded(1))
    const cells=new Set(b.units.map(u=>u.x+','+u.y))
    assert.equal(cells.size,b.units.length,war.name)
    for(const u of b.units) assert.equal(solid(data,b.map,u),false,war.name)
    const seen=new Set([b.units[0].x+','+b.units[0].y]),open=[b.units[0]]
    for(const p of open) for(const [x,y] of directions){
      const q={x:p.x+x,y:p.y+y}
      if(!seen.has(q.x+','+q.y)&&!solid(data,b.map,q)){seen.add(q.x+','+q.y);open.push(q)}
    }
    for(const u of b.units) assert.ok(seen.has(u.x+','+u.y),war.name+' '+u.person.name)
  })
})
test('群战移动：步数、停在敌人身旁、不穿人',()=>{
  const state=party(6),b=setup(state,data,3,[0,1],seeded(1))
  const hu=b.units[1],foe=b.units.find(u=>u.side)
  assert.equal(stepsOf(hu),Math.min(RULES.maxSteps,Math.floor(hu.person.lightness/15)+1))
  assert.equal(stepsOf({...b.units[0],person:{...b.units[0].person,lightness:5}}),2)
  const spots=walkable(b,data,hu)
  for(const s of spots){
    assert.ok(s.steps<=stepsOf(hu))
    if(s.steps) assert.equal(unitAt(b,s),undefined)
    // Nobody walks on from a cell next to an enemy.
    if(s.from?.steps) assert.ok(b.units.every(u=>!u.side||distance(u,s.from)>1))
  }
  const to=spots.at(-1),path=move(b,data,hu,to)
  assert.equal(path.length,to.steps)
  assert.deepEqual([hu.x,hu.y],[to.x,to.y])
  assert.throws(()=>move(b,data,hu,foe))
})
test('四种攻击范围',()=>{
  const from={x:10,y:10},shape=(kind,range,blast=0)=>({area:kind,range,blast})
  const cells=(m,t)=>area(m,from,t).map(p=>[p.x,p.y])
  assert.deepEqual(cells(shape(0,3),{x:12,y:11}),[[12,11]])
  assert.deepEqual(cells(shape(1,3),{x:10,y:12}),[[10,11],[10,12],[10,13]])
  assert.equal(cells(shape(2,2),from).length,8)
  assert.equal(cells(shape(3,4,1),{x:12,y:12}).length,9)
  // Skills of each kind exist, and ranges grow with the level.
  for(const kind of [0,1,2,3]) assert.ok(data.skills.some(s=>s.area===kind))
  for(const s of data.skills) assert.ok(s.range.every((r,i)=>r>0&&(!i||r>=s.range[i-1])),s.name)
})
test('群战行动：格挡减伤并反击，等待一次，内力体力不足',()=>{
  const state=party(0),b=setup(state,data,2,[1],seeded(1))
  const hu=b.units[0],yan=b.units[1]
  Object.assign(yan,{x:hu.x+1,y:hu.y})
  b.queue=[0,1]
  act(b,state,data,{type:'wait'})
  assert.deepEqual(b.queue,[1,0])
  b.queue=[0,1]
  assert.throws(()=>act(b,state,data,{type:'wait'}))
  const inner=hu.person.inner
  act(b,state,data,{type:'guard'})
  assert.equal(hu.person.inner,inner-RULES.guardCost)
  const [attack,hit,back]=act(b,state,data,{type:'attack',slot:0,target:hu},()=>.5)
  assert.equal(attack.type,'attack')
  assert.deepEqual([hit.to,hit.guarded,hit.counter],[0,true,false])
  assert.ok(hit.amount<=5)
  assert.deepEqual([back.by,back.to,back.counter],[0,1,true])
  assert.equal(hu.person.inner,inner-RULES.guardCost,'反击不耗内力')
  b.queue=[0,1]
  hu.person.inner=0
  assert.equal(movesOf(data,hu)[0].power,0)
  assert.throws(()=>act(b,state,data,{type:'guard'}))
  hu.person.stamina=9
  assert.throws(()=>act(b,state,data,{type:'attack',slot:0,target:yan}))
  // Resting ends the stance.
  act(b,state,data,{type:'rest'})
  assert.equal(hu.guard,false)
})
test('群战用药：只有队员能用行囊，没有作用时不消耗回合',()=>{
  const state=party(0),b=setup(state,data,2,[0,1],seeded(1))
  b.queue=[0,1,2]
  give(state,3,1)
  const count=state.bag.get(3)
  assert.throws(()=>act(b,state,data,{type:'item',item:3}))
  assert.deepEqual([state.bag.get(3),b.queue[0]],[count,0])
  b.units[0].person.life=1
  const [event]=act(b,state,data,{type:'item',item:3})
  assert.ok(event.changes.life>0)
  assert.equal(state.bag.get(3)??0,count-1)
  b.queue=[2]
  assert.throws(()=>act(b,state,data,{type:'item',item:3}))
})
test('群战：同样的随机数，同样的过程',()=>{
  const once=()=>{
    const state=party(6),rng=seeded(9),b=setup(state,data,5,[0,1],rng)
    autoplay(b,state,data,rng)
    return JSON.stringify([b,finish(b,data,rng)])
  }
  assert.equal(once(),once())
  // A battle can be written down half way and go on.
  const state=party(6),b=setup(state,data,5,[0,1],seeded(9))
  for(let i=0;i<9;i++){const {to,action}=choose(b,state,data);move(b,data,onTurn(b),to);act(b,state,data,action,()=>.5)}
  const copy=JSON.parse(JSON.stringify(b))
  assert.deepEqual(choose(copy,state,data),choose(b,state,data))
})
test('试玩版各场战斗自动都能赢，包括喝了毒茶的伏击',()=>{
  const cases=[[0,()=>newGame(),[0]],[1,()=>party(0,false),[0]],
    [1,()=>{const s=party(0,false);person(s,data,0).inner=0;return s},[0]],
    [2,()=>party(0),[0,1]],[3,()=>party(1),[0,1]],[4,()=>party(5),[1]],[5,()=>party(6),[0,1]],[6,()=>party(6),[0,1]],[53,()=>party(6),[0,1]]]
  for(const [war,make,ours] of cases){
    let won=0
    for(let seed=1;seed<=20;seed++){
      const state=make(),rng=seeded(seed),b=setup(state,data,war,ours,rng)
      if(autoplay(b,state,data,rng)) won++
      const shares=finish(b,data,rng)
      assert.ok(shares.every(s=>s.exp>=0))
      for(const id of ours) assert.ok(person(state,data,id).life>=Math.ceil(person(state,data,id).max_life/5))
    }
    assert.ok(won>=19,data.wars[war].name+' '+won+'/20')
  }
})
test('全部 140 场战斗都能打完',()=>{
  data.wars.forEach((war,id)=>{
    const state=newGame()
    for(const n of [1,37,53,58,49]) join(state,data,n)
    for(const n of [0,...state.team]){settle(person(state,data,n),60000,()=>.5);fresh(person(state,data,n))}
    const rng=seeded(7),b=setup(state,data,id,war.forced?war.ours:[0,...state.team],rng)
    assert.notEqual(autoplay(b,state,data,rng),undefined,war.name)
  })
})
test('战斗人物与特效合集覆盖每一帧',()=>{
  const sheet=path=>JSON.parse(readFileSync(new URL('./content/'+path+'.json',import.meta.url)))
  const people=new Set([0,...data.wars.flatMap(w=>[...w.ours,...w.enemies]),
    ...Object.values(data.events).flat().filter(i=>i[0]===10).map(i=>i[1])])
  for(const id of people){
    const p=data.people[id],{tiles,frames}=sheet('fighters/'+String(p.head).padStart(3,'0'))
    assert.ok(p.anim.some(n=>n>0),p.name)
    for(let i=0;i<4*p.anim.reduce((a,b)=>a+b);i++) assert.ok(tiles[frames[i]],p.name+' '+i)
  }
  effects.forEach((length,i)=>{
    const {tiles,frames}=sheet('effects/'+String(i).padStart(2,'0'))
    assert.equal(frames.length,length)
    assert.ok(frames.every(f=>tiles[f]))
  })
})
test('特效分组与图片数量一致，战场贴图齐全',()=>{
  assert.equal(effects.reduce((a,b)=>a+b),readdirSync(new URL('../sprites/EFT/',import.meta.url)).filter(f=>f.endsWith('.png')).length)
  for(const s of data.skills) assert.ok(effects[s.effect]>0,s.name)
  assert.equal(effectPaths(52).at(-1),'sprites/EFT/0713.png')
  const absent=new Set()
  for(const map of new Set(data.wars.map(w=>w.map))){
    const atlas=JSON.parse(readFileSync(new URL('./content/wars/war_'+String(map).padStart(3,'0')+'.json',import.meta.url)))
    for(let i=map*8192;i<(map+1)*8192;i++) if(data.fields[i]>0){
      const tile=data.fields[i]>>1
      if(atlas.index[tile]===undefined){assert.ok(atlas.absent.includes(tile));absent.add(tile)}
    }
  }
  // Waiting for an export from the original game, see docs/tasks/10a. Shrink this list, never grow it.
  assert.equal(absent.size,19)
})
