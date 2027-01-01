import type {Item,Person,Skill} from './types'

export type Gear={attack:number,defense:number,lightness:number}
export type Fighter=Person&{skill:string,power:number,cost:number,gear:Gear}
/** Weapon + armor bonuses from `items`, or all zero when no item table is given. */
export function gearOf(p:Person,items?:Item[]):Gear{
  const gear:Gear={attack:0,defense:0,lightness:0}
  if(items) for(const slot of ['weapon','armor'] as const){
    const item=items[p[slot]]
    if(item) for(const key of ['attack','defense','lightness'] as const) gear[key]+=item.add[key]??0
  }
  return gear
}
/** Bind battle numbers for the strongest skill. The person object itself stays shared, so
 *  damage and experience apply to the same record that the save holds. */
export function arm(p:Person,skills:Skill[],items?:Item[]):Fighter{
  const options=p.skills.map(([id,points])=>{
    const level=1+Math.floor(points/100),s=skills[id]
    return {skill:s.name,power:s.power[level-1],cost:s.cost*Math.ceil(level/2)}
  }).sort((a,b)=>b.power-a.power)
  return Object.assign(p,options[0]??{skill:'普通攻击',power:0,cost:0},{gear:gearOf(p,items)})
}
export const lightnessOf=(f:Fighter)=>f.lightness+(f.gear?.lightness??0)
/** First to move: the higher effective lightness wins, a tie goes to the first argument. */
export function firstStrike(a:Fighter,b:Fighter):Fighter{
  return lightnessOf(a)>=lightnessOf(b)?a:b
}
export type Choice='attack'|'guard'|'rest'|'herb'
export const attenuation=(range:number)=>range<10?(100-(range-1)*3)/100:2/3

export function damage(a:Fighter,b:Fighter,range=1,rng=Math.random){
  const roll=(n:number)=>Math.floor(rng()*n)+1
  const power=a.inner>=a.cost?a.power:0
  let base=(3*a.attack+power+2*(a.gear?.attack??0)-6*(b.defense+(b.gear?.defense??0)))/3+roll(7)-4
  if(base<0) base=roll(10)
  return Math.max(roll(8),Math.floor((base+a.stamina/15+b.hurt/20)*attenuation(range)))
}

export function settle(hero:Person,earned:number,rng=Math.random){
  hero.life=Math.max(hero.life,Math.ceil(hero.max_life/5))
  hero.stamina=Math.max(hero.stamina,10)
  hero.exp=Math.min(60000,hero.exp+earned)
  for(const key of ['train_points','item_train_points'] as const)
    hero[key]=Math.min(60000,hero[key]+Math.floor(earned*.8))
  while(hero.level<30 && hero.exp>=25*hero.level*(hero.level+1)){
    hero.level++
    const growth=[30,50,70,90].filter(n=>hero.aptitude>=n).length+2
    hero.max_life+=3*(hero.life_growth+1+Math.floor(rng()*3))
    hero.life=hero.max_life
    hero.max_inner+=(9-growth)*4
    hero.inner=hero.max_inner
    hero.attack+=growth
    hero.defense+=growth
    hero.lightness+=growth
  }
}

export class Duel{
  round=1
  earned=0
  won:boolean|undefined
  hero:Fighter
  enemy:Fighter
  reward:number
  herbs:number
  constructor(hero:Fighter,enemy:Fighter,reward:number,herbs:number){
    this.hero=hero
    this.enemy=enemy
    this.reward=reward
    this.herbs=herbs
  }
  /** A cautious default for automatic fights. */
  advise():Choice{
    const h=this.hero
    if(h.inner>=5) return 'guard'
    return this.herbs?'herb':h.life>h.max_life/2?'attack':'rest'
  }
  play(choice:Choice,rng=Math.random){
    if(this.won!==undefined) throw Error('切磋已结束')
    const h=this.hero,e=this.enemy
    const guard=choice==='guard'
    if(guard && h.inner<5 || choice==='herb' && !this.herbs) throw Error('资源不足')
    if(guard) h.inner-=5
    const actions:{actor:number,text:string}[]=[]
    const strike=(a:Fighter,b:Fighter,actor:number)=>{
      const skill=a.inner>=a.cost?a.skill:'普通攻击'
      const raw=damage(a,b,1,rng)
      const hit=guard && actor===1?Math.max(1,Math.floor(raw*.12)):raw
      a.inner=Math.max(0,a.inner-a.cost)
      a.stamina=Math.max(0,a.stamina-3)
      const dealt=Math.min(hit,b.life)
      b.life-=dealt
      if(actor===0) this.earned+=Math.floor(dealt/5)+(b.life?0:b.level*10)
      actions.push({actor,text:(guard && !actor?'反击':skill)+' −'+dealt})
    }
    const mine=()=>{
      if(choice==='rest'||choice==='herb'){
        if(choice==='herb') this.herbs--
        h.inner=Math.min(h.max_inner,h.inner+(choice==='herb'?30:10))
        if(choice==='rest'){
          h.stamina=Math.min(100,h.stamina+15)
          h.life=Math.min(h.max_life,h.life+8)
        }
        actions.push({actor:0,text:choice==='rest'?'调息':'服用人蔘'})
      }else strike(h,e,0)
    }
    const theirs=()=>strike(e,h,1)
    for(const act of guard||firstStrike(h,e)===e?[theirs,mine]:[mine,theirs]){
      act()
      if(!h.life||!e.life){
        this.won=!e.life
        if(this.won) this.earned+=this.reward
        settle(h,this.earned,rng)
        break
      }
    }
    this.round++
    return actions
  }
}
