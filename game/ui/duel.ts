import {Duel,type Fighter,type Choice} from '../core/battle'
import {fightPaths,image,url,warPath} from './assets'

const dialog=document.querySelector<HTMLDialogElement>('#duel')!
const field=dialog.querySelector<HTMLElement>('.field')!
const log=document.querySelector('#log')!
const choices=document.querySelector('#choices')!
const sprites=['self','foe'].map(id=>document.getElementById(id) as HTMLImageElement)
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
dialog.oncancel=e=>e.preventDefault()
/** Our side faces ↖ and the enemy faces ↘. */
export const fightImages=(p:Fighter|{head:number,anim:number[]},ours:boolean)=>fightPaths(p,ours?2:1)

function showStats(id:string,p:Fighter){
  const meter=document.createElement('meter')
  meter.max=p.max_life
  meter.value=p.life
  meter.low=p.max_life*.3
  meter.optimum=p.max_life
  const panel=document.getElementById(id)!
  panel.textContent=p.name+' · '+p.level+' 级'
  panel.append(meter,'生命 '+p.life+'/'+p.max_life+'　内力 '+p.inner)
}
function button(label:string,act:()=>void,disabled=false){
  const el=document.createElement('button')
  el.textContent=label
  el.disabled=disabled
  el.onclick=act
  choices.append(el)
}
const frames=(p:Fighter,actor:number)=>fightImages(p,actor===0).map(path=>image(path)!.src)
function stage(hero:Fighter,enemy:Fighter,map:number,title:string){
  dialog.setAttribute('aria-label',title)
  field.style.backgroundImage=`url("${url(warPath(map))}")`
  showStats('hero',hero)
  showStats('enemy',enemy)
  ;[hero,enemy].forEach((p,i)=>{sprites[i].src=frames(p,i)[0];sprites[i].alt=p.name})
  choices.replaceChildren()
}
/** Shows both sides and resolves with the picked option, or -1 for the last "decline" button. */
export function choose(hero:Fighter,enemy:Fighter,map:number,text:string,options:string[],decline?:string):Promise<number>{
  stage(hero,enemy,map,'迎战'+enemy.name)
  log.textContent=text
  dialog.showModal()
  return new Promise(resolve=>{
    const answer=(n:number)=>()=>{dialog.close();resolve(n)}
    options.forEach((label,i)=>button(label,answer(i)))
    if(decline) button(decline,answer(-1))
  })
}
export function fight(duel:Duel,map:number,wave:string,next:string):Promise<boolean>{
  const {hero,enemy}=duel
  let auto=false
  return new Promise(resolve=>{
    function render(){
      showStats('hero',hero)
      showStats('enemy',enemy)
      choices.replaceChildren()
      if(duel.won!==undefined){
        log.textContent=(duel.won?'获胜':'惜败')+' · 经验 +'+duel.earned+' · '+hero.name+' '+hero.level+' 级'
        button(duel.won&&next?next:'继续剧情',()=>{dialog.close();resolve(duel.won!)})
        return
      }
      if(auto){
        button('停止自动',()=>{auto=false})
        void play(duel.advise())
        return
      }
      button(hero.skill,()=>play('attack'))
      button('格挡反击 −5 内',()=>play('guard'),hero.inner<5)
      button('调息',()=>play('rest'))
      if(duel.herbs) button('人蔘 ×'+duel.herbs,()=>play('herb'))
      button('自动',()=>{auto=true;render()})
    }
    async function play(choice:Choice){
      if(!auto) choices.querySelectorAll('button').forEach(b=>b.disabled=true)
      const round=duel.round
      const lines:string[]=[]
      for(const {actor,text} of duel.play(choice)){
        lines.push(text)
        log.textContent=wave+'第 '+round+' 回合　'+lines.join(' · ')
        const sprite=sprites[actor]
        const dx=(actor?-1:1)*dialog.clientWidth*.17
        const steps=frames([hero,enemy][actor],actor)
        sprite.animate([{transform:'none'},{transform:'translateX('+dx+'px)'},{transform:'none'}],auto?180:360)
        for(const src of steps){
          sprite.src=src
          await pause(auto?16:36)
        }
        sprite.src=steps[0]
      }
      render()
    }
    stage(hero,enemy,map,'迎战'+enemy.name)
    log.textContent=wave+'格挡可减伤并反击，调息恢复生命与内力。'
    render()
    dialog.showModal()
  })
}
