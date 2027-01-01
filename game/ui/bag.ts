import {equip,label,refusal,take,trainNeed,unequip,userOf} from '../core/items'
import {person,type State} from '../core/state'
import type {GameData,Item} from '../core/types'
import {itemPath,url} from './assets'
import {drawTeam} from './team'

export type BagHost={
  state:State,data:GameData
  canOperate:()=>boolean
  onChange:()=>void
  onLeave:(id:number)=>void
  onClose:()=>void
  notify:(text:string)=>void
}

const dialog=document.querySelector<HTMLDialogElement>('#pack')!
const bagTab=document.querySelector<HTMLButtonElement>('#pack-tab-bag')!
const teamTab=document.querySelector<HTMLButtonElement>('#pack-tab-team')!
const bagPanel=document.querySelector<HTMLElement>('.pack-bag')!
const teamPanel=document.querySelector<HTMLElement>('.pack-team')!

const EFFECT_ORDER=['max_life','max_inner','life','inner','stamina']
/** Presentation only: the actual gains are decided by take()/train() in core/items.ts. */
function formatChanges(add:Record<string,number>):string{
  const keys=[...EFFECT_ORDER.filter(k=>k in add),...Object.keys(add).filter(k=>!EFFECT_ORDER.includes(k))]
  return keys.map(k=>label(k)+' '+(add[k]>0?'+':'')+add[k]).join('、')
}
function formatNeed(item:Item,data:GameData):string{
  const parts=Object.entries(item.need).map(([field,value])=>
    field==='aptitude'&&value<0?label(field)+' 不超过 '+Math.abs(value):label(field)+' '+value+' 以上')
  if(item.nature<2) parts.push('内力'+(item.nature?'阳':'阴')+'性或调和')
  if(item.only>=0) parts.unshift('限'+data.people[item.only].name)
  return parts.join('、')||'无'
}

let host:BagHost|undefined
let tab:'bag'|'team'='bag'
let selected:number|undefined
/** Member waiting on the second click for 葵花寶典 (93) / 辟邪劍譜 (78). */
let dangerFor:number|undefined

function members(){return [0,...host!.state.team]}
function makeButton(text:string,disabled:boolean,onclick?:()=>void){
  const el=document.createElement('button')
  el.type='button'
  el.textContent=text
  el.disabled=disabled
  if(onclick&&!disabled) el.onclick=onclick
  return el
}

function renderGrid(entries:[number,number][]){
  const grid=document.createElement('div')
  grid.className='pack-grid'
  // Materialise members first so userOf() can see who wears or trains an item.
  for(const id of members()) person(host!.state,host!.data,id)
  for(const [id,count] of entries){
    const item=host!.data.items[id]
    const cell=document.createElement('button')
    cell.type='button'
    cell.className='pack-cell'+(id===selected?' selected':'')
    cell.setAttribute('aria-label',item.name+' × '+count)
    const fallback=document.createElement('span')
    fallback.className='pack-fallback'
    fallback.hidden=true
    fallback.textContent=item.name[0]
    const icon=document.createElement('img')
    icon.className='pack-icon'
    icon.alt=''
    icon.width=40
    icon.height=40
    icon.onerror=()=>{icon.hidden=true;fallback.hidden=false}
    const src=url(itemPath(id))
    if(src) icon.src=src
    else fallback.hidden=false
    const badge=document.createElement('span')
    badge.className='pack-count'
    badge.textContent='× '+count
    cell.append(icon,fallback,badge)
    const user=userOf(host!.state,id)
    if(user!==undefined){
      const marker=document.createElement('span')
      marker.className='pack-user'
      marker.textContent=person(host!.state,host!.data,user).name[0]
      cell.append(marker)
    }
    cell.onclick=()=>{selected=id;dangerFor=undefined;renderBag()}
    grid.append(cell)
  }
  return grid
}

function memberRow(actions:HTMLElement,note?:string){
  const row=document.createElement('div')
  row.className='pack-member'
  row.append(actions)
  if(note){
    const reason=document.createElement('span')
    reason.className='pack-reason'
    reason.textContent=note
    row.append(reason)
  }
  return row
}

function renderDetail(itemId:number,count:number){
  const detail=document.createElement('div')
  detail.className='pack-detail'
  const item:Item=host!.data.items[itemId]
  const head=document.createElement('h3')
  head.textContent=item.name+' × '+count
  detail.append(head)
  if(item.desc){
    const desc=document.createElement('p')
    desc.textContent=item.desc
    detail.append(desc)
  }
  if(item.type===3){
    const effect=document.createElement('p')
    effect.textContent='效果：'+formatChanges(item.add)
    detail.append(effect)
    const actions=document.createElement('div')
    actions.className='pack-actions'
    for(const id of members()){
      const p=person(host!.state,host!.data,id)
      const button=makeButton(p.name+' '+p.life+'/'+p.max_life,!host!.canOperate(),()=>{
        const index=[...host!.state.bag].findIndex(([bagId])=>bagId===itemId)
        const changes=take(host!.state,host!.data,id,itemId)
        if(!Object.keys(changes).length){host!.notify('现在不需要');return}
        host!.notify('效果：'+formatChanges(changes))
        host!.onChange()
        if(!host!.state.bag.has(itemId)){
          const rest=[...host!.state.bag]
          selected=rest.length?rest[Math.min(index,rest.length-1)][0]:undefined
        }
        renderBag()
      })
      actions.append(memberRow(button))
    }
    detail.append(actions)
  }else if(item.type===1){
    if(Object.keys(item.add).length){
      const effect=document.createElement('p')
      effect.textContent='加成：'+formatChanges(item.add)
      detail.append(effect)
    }
    const actions=document.createElement('div')
    actions.className='pack-actions'
    for(const id of members()){
      const p=person(host!.state,host!.data,id)
      const slot=p.weapon===itemId?'weapon':p.armor===itemId?'armor':undefined
      if(slot){
        actions.append(memberRow(makeButton(p.name+' · 卸下',!host!.canOperate(),()=>{
          if(unequip(host!.state,host!.data,id,slot)){host!.onChange();renderBag()}
          else host!.notify('现在不能卸下')
        })))
      }else{
        const reason=refusal(host!.state,host!.data,id,itemId)
        actions.append(memberRow(makeButton(p.name+' · 装备',!!reason||!host!.canOperate(),()=>{
          if(equip(host!.state,host!.data,id,itemId)){host!.onChange();renderBag()}
          else host!.notify(refusal(host!.state,host!.data,id,itemId)??'不能装备')
        }),reason))
      }
    }
    detail.append(actions)
  }else if(item.type===2){
    const effect=document.createElement('p')
    const parts:string[]=[]
    if(item.skill>=0) parts.push('武功：'+host!.data.skills[item.skill].name)
    if(Object.keys(item.add).length) parts.push(formatChanges(item.add))
    effect.textContent='练成：'+(parts.join('，')||'无')
    detail.append(effect)
    const need=document.createElement('p')
    need.textContent='条件：'+formatNeed(item,host!.data)
    detail.append(need)
    const actions=document.createElement('div')
    actions.className='pack-actions'
    const doEquip=(id:number)=>{
      const p=person(host!.state,host!.data,id),points=p.train_points
      if(equip(host!.state,host!.data,id,itemId)){
        dangerFor=undefined
        // Saved-up points are spent at once.
        if(p.train_points<points) host!.notify(p.name+' 练成 '+item.name)
        host!.onChange()
        renderBag()
      }
      else host!.notify(refusal(host!.state,host!.data,id,itemId)??'不能修炼')
    }
    for(const id of members()){
      const p=person(host!.state,host!.data,id)
      if(p.train_item===itemId){
        const needPoints=trainNeed(host!.state,host!.data,id)
        const note=needPoints===undefined?'已练满':'进度 '+p.train_points+'/'+needPoints
        actions.append(memberRow(makeButton(p.name+' · 停止',!host!.canOperate(),()=>{
          if(unequip(host!.state,host!.data,id,'train_item')){host!.onChange();renderBag()}
          else host!.notify('现在不能停止')
        }),note))
      }else if(dangerFor===id){
        const row=document.createElement('div')
        row.className='pack-member'
        const warning=document.createElement('p')
        warning.className='pack-reason'
        warning.textContent='修炼此功必先自宫，停止修炼也无法恢复。确定要修炼吗？'
        const confirm=makeButton('确认修炼',!host!.canOperate(),()=>doEquip(id))
        const cancel=makeButton('取消',false,()=>{dangerFor=undefined;renderBag()})
        row.append(warning,confirm,cancel)
        actions.append(row)
      }else{
        const reason=refusal(host!.state,host!.data,id,itemId)
        actions.append(memberRow(makeButton(p.name+' · 修炼',!!reason||!host!.canOperate(),()=>{
          if(itemId===93||itemId===78){dangerFor=id;renderBag()}
          else doEquip(id)
        }),reason))
      }
    }
    detail.append(actions)
  }else{
    if(item.type===0){
      const note=document.createElement('p')
      note.className='pack-note'
      note.textContent='在合适的地方会自动用上'
      detail.append(note)
    }
  }
  return detail
}

function renderBag(){
  if(!host) return
  bagPanel.replaceChildren()
  const entries=[...host.state.bag] as [number,number][]
  if(!entries.some(([id])=>id===selected)) selected=entries[0]?.[0]
  if(!entries.length){
    const empty=document.createElement('p')
    empty.textContent='行囊是空的'
    bagPanel.append(empty)
    return
  }
  bagPanel.append(renderGrid(entries))
  if(selected!==undefined){
    const count=host.state.bag.get(selected)??0
    if(count) bagPanel.append(renderDetail(selected,count))
  }
}

function renderTeam(){
  if(!host) return
  drawTeam(teamPanel,{state:host.state,data:host.data,canOperate:host.canOperate,
    onLeave:id=>{dialog.close();host!.onLeave(id)}})
}

function showTab(next:'bag'|'team'){
  tab=next
  bagTab.setAttribute('aria-selected',String(next==='bag'))
  teamTab.setAttribute('aria-selected',String(next==='team'))
  bagPanel.hidden=next!=='bag'
  teamPanel.hidden=next!=='team'
  if(next==='bag') renderBag()
  else renderTeam()
}

export function openBag(next:BagHost){
  if(dialog.open) return
  host=next
  tab='bag'
  selected=[...next.state.bag][0]?.[0]
  dangerFor=undefined
  dialog.addEventListener('close',()=>host?.onClose(),{once:true})
  showTab('bag')
  dialog.showModal()
}

bagTab.onclick=()=>showTab('bag')
teamTab.onclick=()=>showTab('team')
document.querySelector<HTMLButtonElement>('.pack-close')!.onclick=()=>dialog.close()
dialog.addEventListener('click',e=>{if(e.target===dialog) dialog.close()})
