import test from 'node:test'
import assert from 'node:assert/strict'
import {destination,route,canMove,run} from './engine.ts'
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
