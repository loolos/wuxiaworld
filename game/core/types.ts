export type Point={x:number,y:number}
export type Trigger='空格'|'物品'|'路过'
export type Slot=Point&{slot:number,block:number,triggers:Partial<Record<Trigger,number>>,anim:number[]}
/** [opcode, ...arguments] */
export type Instruction=number[]
export type Skill={name:string,type:number,cost:number,power:number[]}
export type Person={
  head:number,name:string,sex:number,level:number,exp:number,life:number,max_life:number,life_growth:number,
  hurt:number,poison:number,stamina:number,inner:number,max_inner:number,inner_nature:number,
  attack:number,defense:number,lightness:number,train_points:number,item_train_points:number,
  aptitude:number,fame:number,morality:number,poison_use:number,
  skills:[number,number][],items:[number,number][],anim:number[]
}
export type War={name:string,map:number,exp:number,ours:number[],forced:boolean,enemies:number[]}
/** Read-only tables decoded from the original game. */
export type GameData={
  people:Person[],items:string[],skills:Skill[],wars:War[]
  scenes:{name:string,slots:Slot[],entry:Point,exits:Point[],gates:Point[]}[]
  events:Record<number,Instruction[]>
  talk:Record<number,string>
  walkers:Record<number,[number,number]>
  /** 64 rows (y) of 64 characters (x). '.' is floor and '#' is solid. */
  walk:Record<number,string[]>
}
