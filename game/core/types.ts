export type Point={x:number,y:number}
export type Trigger='空格'|'物品'|'路过'
/** `anim` is [current, last, first, delay]. */
export type Slot=Point&{slot:number,block:number,triggers:Partial<Record<Trigger,number>>,anim:number[]}
/** [opcode, ...arguments] */
export type Instruction=number[]
export type Skill={name:string,type:number,cost:number,power:number[]
  /** 0 one cell, 1 line, 2 cross, 3 square. `range` and `blast` go by level, like `power`. */
  area:number,range:number[],blast:number[]
  /** Group of EFT pictures, see content/effects.ts. */
  effect:number
  poison:number
  /** Three skills take inner force instead of life. */
  drains:boolean,drain:number[]}
export type Person={
  head:number,name:string,sex:number,level:number,exp:number,life:number,max_life:number,life_growth:number,
  hurt:number,poison:number,stamina:number,inner:number,max_inner:number,inner_nature:number,
  attack:number,defense:number,lightness:number,train_points:number,item_train_points:number,
  aptitude:number,fame:number,morality:number,poison_use:number,
  medical:number,antidote:number,anti_poison:number,fist:number,sword:number,knife:number,
  special_weapon:number,hidden_weapon:number,wugong_common:number,poison_attack:number,double_strike:number,
  weapon:number,armor:number,train_item:number,
  skills:[number,number][],items:[number,number][],anim:number[]
}
export type Item={name:string,desc:string,type:number,equip:number,skill:number,only:number,exp:number,nature:number,
  change:number,add:Record<string,number>,need:Record<string,number>}
export type War={name:string,map:number,exp:number,ours:number[],forced:boolean,places:Point[],enemies:number[],enemyPlaces:Point[]}
/** Read-only tables decoded from the original game. */
export type GameData={
  people:Person[],items:Item[],skills:Skill[],wars:War[]
  scenes:{name:string,slots:Slot[],entry:Point,exits:Point[],gates:Point[]}[]
  events:Record<number,Instruction[]>
  talk:Record<number,string>
  walkers:Record<number,[number,number]>
  /** 100 scenes x 6 layers x 64 rows (y) x 64 cells (x): ground, building, air, slot, and the
   *  heights of building and air. Values are picids; the tile number is picid >> 1. */
  grids:Int16Array
  /** 26 battlefields x 2 layers (ground, building) x 64 x 64, same tile numbers as the scenes. */
  fields:Int16Array
}
