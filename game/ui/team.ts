import {gearOf} from '../core/battle'
import {person,type State} from '../core/state'
import type {GameData} from '../core/types'
import {mayLeave} from '../content/team'
import {facePath,url} from './assets'

export type TeamHost={
  state:State,data:GameData
  canOperate:()=>boolean
  /** Close the pack dialog first, then run the farewell script. */
  onLeave:(id:number)=>void
}

let confirming:number|undefined

/** Draws one card per member, hero first. Only rendering: leaving goes through the host. */
export function drawTeam(container:HTMLElement,{state,data,canOperate,onLeave}:TeamHost){
  const render=()=>{
    container.replaceChildren()
    for(const id of [0,...state.team]){
      const p=person(state,data,id)
      const card=document.createElement('section')
      card.className='team-card'
      const face=document.createElement('img')
      face.className='team-face'
      face.alt=p.name
      face.src=url(facePath(p.head))??''
      const info=document.createElement('div')
      info.className='team-info'
      const head=document.createElement('h3')
      head.textContent=p.name+' · '+p.level+' 级 · '+p.exp+' 经验'
      const stats=document.createElement('p')
      const gear=gearOf(p,data.items)
      const shown=(base:number,bonus:number)=>bonus?base+' +'+bonus:String(base)
      stats.className='team-stats'
      for(const text of ['生命 '+p.life+'/'+p.max_life,'内力 '+p.inner+'/'+p.max_inner,'体力 '+p.stamina,
        '攻击 '+shown(p.attack,gear.attack),'防御 '+shown(p.defense,gear.defense),'轻功 '+shown(p.lightness,gear.lightness),
        '资质 '+p.aptitude]) stats.append(Object.assign(document.createElement('span'),{textContent:text}))
      const skills=document.createElement('p')
      skills.textContent=p.skills.length
        ?'武功：'+p.skills.map(([skill,points])=>data.skills[skill].name+' '+(Math.floor(points/100)+1)+' 级').join('、')
        :'武功：无'
      const gearLine=document.createElement('p')
      const named=(item:number)=>item>=0?data.items[item].name:'无'
      gearLine.textContent='武器：'+named(p.weapon)+'　防具：'+named(p.armor)+'　修炼：'+named(p.train_item)
      info.append(head,stats,skills,gearLine)
      card.append(face,info)
      if(id!==0){
        const side=document.createElement('div')
        side.className='team-side'
        const reason=mayLeave(state,id)
        const button=document.createElement('button')
        button.type='button'
        if(confirming===id){
          button.textContent='确认请离'
          const note=document.createElement('p')
          note.className='team-note'
          note.textContent='确认请 '+p.name+' 离队？他将回到住处，需要时再去邀请。'
          const cancel=document.createElement('button')
          cancel.type='button'
          cancel.textContent='取消'
          cancel.onclick=()=>{confirming=undefined;render()}
          button.onclick=()=>{confirming=undefined;onLeave(id)}
          side.append(note,button,cancel)
        }else{
          button.textContent='请他离队'
          button.disabled=!!reason||!canOperate()
          if(button.disabled) button.onclick=null
          else button.onclick=()=>{confirming=id;render()}
          side.append(button)
          if(reason){
            const note=document.createElement('p')
            note.className='team-note'
            note.textContent=reason
            side.append(note)
          }else if(!canOperate()){
            const note=document.createElement('p')
            note.className='team-note'
            note.textContent='剧情进行中，暂不能操作'
            side.append(note)
          }
        }
        card.append(side)
      }
      container.append(card)
    }
  }
  confirming=undefined
  render()
}
