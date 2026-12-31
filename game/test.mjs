import test from 'node:test'
import assert from 'node:assert/strict'
import {chestAt,walkFrame,directions,destination,route,canMove,run} from './engine.ts'
import config from './vite.config.mjs'
const {scene,events,talk}=JSON.parse(config.define.GAME)
test('胡斐阻挡与边界',()=>{
  assert.equal(canMove({x:24,y:19},scene.slots),false)
  assert.equal(canMove({x:24,y:20},scene.slots),true)
  assert.equal(canMove({x:-1,y:20},scene.slots),false)
})
test('七句全部结束后才改写入口',()=>{
  const slot=structuredClone(scene.slots[0])
  const script=run(events[1],slot,new Map())
  for(let i=0;i<7;i++){
    assert.equal(script.next().value.line,i)
    assert.ok(talk[i])
    assert.equal(slot.triggers.空格,1)
  }
  assert.ok(script.next().done)
  assert.deepEqual(slot.triggers,{空格:2,物品:10})
})
test('开箱发放物品并移除入口',()=>{
  const bag=new Map()
  for(const slot of structuredClone(scene.slots.slice(2))){
    assert.deepEqual([...run(events[slot.triggers.空格],slot,bag)],[{morality:-1}])
    assert.equal(slot.triggers.空格,undefined)
    assert.equal(slot.anim[0],2468)
  }
  assert.deepEqual([...bag],[[11,3],[174,150]])
})
test('屏幕偏移反算等距网格并限制边界',()=>{
  const p={x:24,y:20}
  assert.deepEqual(destination(p,72,0),{x:26,y:18})
  assert.deepEqual(destination(p,0,-36),{x:22,y:18})
  assert.deepEqual(destination(p,-3000,0),{x:2,y:60})
})
test('点击胡斐停在邻格，点击身后可以绕行',()=>{
  const p={x:24,y:20}
  assert.deepEqual(route(p,scene.slots[0],scene.slots),[])
  assert.equal(route(p,{x:24,y:18},scene.slots).length,4)
})

import {Duel,damage,settle,attenuation} from './battle.ts'
const data=JSON.parse(config.define.GAME)
test('切磋可拒绝，事件入口保持原状',()=>{
  const slot=structuredClone(scene.slots[0])
  const script=run(events[2],slot,new Map())
  assert.equal(script.next().value.line,18)
  assert.ok(script.next().value.ask)
  assert.ok(script.next(false).done)
})
for(const won of [true,false]){
  test('切磋分支与再访 '+won,()=>{
    const [hero,enemy]=structuredClone(data.people)
    const duel=new Duel(hero,enemy,150,0)
    while(duel.won===undefined) duel.play(won?'guard':'attack',()=>.5)
    assert.equal(duel.won,won)
    assert.ok(hero.life>=hero.max_life/5)
    assert.equal(hero.level,won?3:1)
    assert.equal(hero.train_points,Math.floor(duel.earned*.8))
    assert.throws(()=>duel.play('attack'))
    const slots=structuredClone(scene.slots)
    const script=run(events[2],slots[0],new Map(),slots,hero)
    script.next();script.next()
    assert.equal(script.next(true).value.line,19)
    assert.equal(script.next().value.battle,0)
    assert.equal(script.next(won).value.line,won?9:7)
    Array.from(script)
    assert.equal(slots[0].triggers.空格,won?3:4)
    assert.equal(slots[1].triggers.路过,won?8:9)
    Array.from(run(events[slots[1].triggers.路过],slots[1],new Map(),slots))
    assert.equal(slots[0].triggers.空格,won?5:6)
  })
}
test('距离衰减、内力消耗与生命下限',()=>{
  const [hero,enemy]=structuredClone(data.people)
  assert.equal(attenuation(10),2/3)
  assert.ok(damage(enemy,hero,1,()=>.5)>damage(enemy,hero,9,()=>.5))
  hero.inner=0
  const d=new Duel(hero,enemy,150,1)
  assert.throws(()=>d.play('guard'))
  d.play('herb',()=>.5)
  assert.equal(d.herbs,0)
  assert.equal(hero.inner,hero.max_inner)
  hero.life=0
  settle(hero,0)
  assert.equal(hero.life,7)
})
test('再访按原脚本选择战斗与奖励',()=>{
  for(const [id,warId,exp] of [[5,7,50],[6,0,150]]){
    const script=run(events[id],structuredClone(scene.slots[0]),new Map())
    assert.equal(script.next().value.line,20)
    script.next()
    script.next(true)
    assert.equal(script.next().value.battle,warId)
    assert.equal(data.wars.find(w=>w.id===warId).exp,exp)
    assert.equal(script.next(false).value.line,id===5?21:7)
  }
})

test('阎基伏击胜负分支与刀谱获取',()=>{
  for(const won of [false,true]){
    const slots=structuredClone(data.yan)
    const bag=new Map()
    const script=run(events[20],slots[0],bag,slots)
    for(let i=53;i<=59;i++) assert.equal(script.next().value.line,i)
    assert.equal(script.next().value.battle,1)
    if(!won){
      assert.ok(script.next(false).value.defeat)
      continue
    }
    assert.equal(script.next(true).value.line,60)
    Array.from(script)
    assert.equal(slots[0].triggers.路过,undefined)
    const chest=slots.find(s=>s.slot===2)
    Array.from(run(events[22],chest,bag,slots))
    assert.equal(bag.get(133),1)
    assert.equal(chest.triggers.空格,undefined)
  }
})
test('交还缺页后可暂缓邀请，已打开的木箱不刷新',()=>{
  const slots=structuredClone(scene.slots)
  const bag=new Map([[133,1]])
  const team=[]
  Array.from(run(events[13],slots[2],bag))
  Array.from(run(events[10],slots[0],bag,slots,undefined,team))
  assert.ok(bag.has(133))
  const script=run(events[10],slots[0],bag,slots,undefined,team,133)
  for(let i=24;i<=28;i++) assert.equal(script.next().value.line,i)
  assert.equal(script.next().value.morality,2)
  assert.ok(script.next().value.invite)
  assert.ok(script.next(false).done)
  assert.equal(slots[0].triggers.空格,11)
  assert.equal(slots[2].triggers.空格,undefined)
  assert.equal(slots[3].triggers.空格,834)
  assert.ok(!bag.has(133))
  const again=run(events[11],slots[0],bag,slots,undefined,team)
  again.next()
  assert.ok(again.next().value.invite)
  again.next(true)
  Array.from(again)
  assert.deepEqual(team,[1])
  assert.equal(slots[0].triggers.空格,undefined)
})

import {visits,visitSlots,ready,recover} from './story.ts'
test('胡斐同行，追回七心海棠、求药、治眼、胡苗决战取书',()=>{
  const bag=new Map(),hero={fame:0},wars=[]
  for(const [index,v] of visits.entries()){
    assert.ok(ready(index,bag))
    const local=visitSlots(data.locations[v.map])
    const script=run(events[v.id],local[v.slot],bag,local,hero,[1],v.item)
    for(let n=script.next();!n.done;n=script.next(true)){
      if(n.value.line!==undefined){
        assert.ok(data.talk[n.value.line])
        assert.ok(data.frames['face'+n.value.face])
      }
      if(n.value.battle!==undefined) wars.push(n.value.battle)
      assert.ok(!n.value.defeat)
    }
  }
  assert.deepEqual(wars,[2,3,4])
  assert.deepEqual([...bag],[[116,1],[144,1]])
  assert.equal(ready(visits.length,bag),false)
})
test('无药不可治眼，拒战或落败不发书',()=>{
  assert.equal(ready(4,new Map()),false)
  for(const accept of [false,true]){
    const bag=new Map(),local=visitSlots(data.locations.miao)
    const script=run(events[33],local[8],bag,local,{fame:0},[1])
    assert.equal(script.next().value.line,130)
    assert.ok(script.next().value.ask)
    const next=script.next(accept)
    if(accept){
      assert.equal(next.value.battle,4)
      assert.equal(script.next(false).value.line,135)
    }
    assert.ok(script.next().done)
    assert.equal(bag.size,0)
  }
})
test('胡斐持刀出战可击败苗人凤',()=>{
  const hu={...data.people[1],power:data.blade.attack_10,cost:data.blade.inner_cost*5}
  for(let i=0;i<5;i++) settle(hu,1200,()=>.5)
  recover(hu)
  const duel=new Duel(hu,{...data.people[3]},500,0)
  while(duel.won===undefined) duel.play(hu.inner>=5?'guard':'attack',()=>.5)
  assert.ok(duel.won)
})

test('四个等距方向使用对应的站立帧和六张行走帧',()=>{
  const origin={x:30,y:30}
  for(const [dx,dy,first] of [[18,9,2508],[-18,9,2522],[-18,-9,2515],[18,-9,2501]]){
    const target=destination(origin,dx,dy)
    const path=route(origin,target,[])
    assert.equal(path.length,1)
    assert.deepEqual(directions[path[0]],[target.x-origin.x,target.y-origin.y])
    for(let step=0;step<=6;step++){
      const frame=walkFrame(path[0],step)
      assert.equal(frame,first+step)
      assert.ok(data.frames[frame])
    }
  }
})

test('点击箱体或标签锁定同一木箱，已相邻时无需再走',()=>{
  const project=({x,y})=>({x:18*(x-y),y:9*(x+y)})
  for(const slots of [scene.slots,data.yan]){
    for(const chest of slots.filter(s=>s.slot>=2&&s.slot<=4)){
      const {x,y}=project(chest)
      for(const dy of [0,12,26,33]){
        assert.equal(chestAt({x,y:y-dy},slots,project),chest)
      }
      const start={x:chest.x+1,y:chest.y}
      assert.deepEqual(route(start,chest,slots,1),[])
      const p={x:24,y:20}
      for(const d of route(p,chest,slots,1)){
        p.x+=directions[d][0]
        p.y+=directions[d][1]
      }
      assert.equal(Math.abs(p.x-chest.x)+Math.abs(p.y-chest.y),1)
    }
  }
  assert.equal(chestAt(project(scene.slots[0]),scene.slots,project),undefined)
})
