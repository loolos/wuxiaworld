import {Duel,type Fighter,type Choice} from './battle'
const dialog=document.querySelector<HTMLDialogElement>('#duel')!
const log=document.querySelector('#log')!
const choices=document.querySelector('#choices')!
const sprites=['self','foe'].map(id=>document.getElementById(id) as HTMLImageElement)
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
dialog.oncancel=e=>e.preventDefault()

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
export function challenge(hero:Fighter,enemy:Fighter,frames:Map<string,HTMLImageElement>,resume:(yes:boolean)=>void){
  dialog.classList.remove('yan','miao')
  dialog.setAttribute('aria-label','胡斐切磋')
  showStats('hero',hero)
  showStats('enemy',enemy)
  sprites.forEach((s,i)=>s.src=frames.get('fight'+([hero,enemy][i].head??i)+'-0')!.src)
  log.textContent=hero.name+' 对 '+enemy.name+' · '+(hero.lightness>=enemy.lightness?hero.name:enemy.name)+'先手'
  choices.replaceChildren()
  function answer(yes:boolean){
    dialog.close()
    resume(yes)
  }
  button('应战',()=>answer(true))
  button('改日再来',()=>answer(false))
  dialog.showModal()
}
export function fight(duel:Duel,frames:Map<string,HTMLImageElement>,resume:(won:boolean)=>void,wave='',more=false){
  const {hero,enemy}=duel
  const yan=enemy.head===4
  const frame=(actor:number,i:number)=>frames.get('fight'+([hero,enemy][actor].head??actor)+'-'+i)!.src
  dialog.setAttribute('aria-label','迎战'+enemy.name)
  dialog.classList.toggle('yan',yan)
  dialog.classList.toggle('miao',enemy.head===3||enemy.head===97)
  sprites[0].alt=hero.name
  sprites[1].alt=enemy.name
  sprites.forEach((s,i)=>s.src=frame(i,0))
  function render(){
    showStats('hero',hero)
    showStats('enemy',enemy)
    choices.replaceChildren()
    if(duel.won!==undefined){
      log.textContent=(duel.won?'切磋获胜':'惜败')+' · 经验 +'+duel.earned+' · 当前等级 '+hero.level
      button(more && duel.won?'休整再战（最多 +15 生命、+30 内力）':'继续剧情',()=>{dialog.close();resume(duel.won!)})
      return
    }
    button(hero.skill,()=>play('attack'))
    button('格挡反击 −5 内',()=>play('guard'),hero.inner<5)
    button('调息',()=>play('rest'))
    if(duel.herbs) button('人蔘 ×'+duel.herbs,()=>play('herb'))
  }
  async function play(choice:Choice){
    choices.querySelectorAll('button').forEach(b=>b.disabled=true)
    const round=duel.round
    const actions=duel.play(choice)
    const lines:string[]=[]
    for(const {actor,text} of actions){
      lines.push(text)
      log.textContent='第 '+round+' 回合　'+lines.join(' · ')
      const sprite=sprites[actor]
      const dx=(actor?-1:1)*dialog.clientWidth*.17
      sprite.animate([{transform:'none'},{transform:'translateX('+dx+'px)'},{transform:'none'}],360)
      for(let i=0;i<10;i++){
        sprite.src=frame(actor,i)
        await pause(36)
      }
      sprite.src=frame(actor,0)
    }
    render()
  }
  log.textContent=wave+'第 1 回合 · 格挡可减伤并反击，调息恢复生命与内力。'
  render()
  dialog.showModal()
}
