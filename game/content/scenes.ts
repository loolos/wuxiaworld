import type {Slot,Point} from '../core/types'

export type SceneView={
  /** Pixel position of cell (0,0) in the stitched image. */
  origin:Point
  /** Text over a slot. The second entry shows once nothing is left to trigger. */
  labels:Record<number,[string,string]>
  /** Repainted areas for changes that the stitched image cannot show. */
  patches?:{file:string,x:number,y:number,when:(slots:Slot[])=>boolean}[]
}
const box:[string,string]=['木箱','已取']
const treasure:[string,string]=['宝箱','已取']
const ore:[string,string]=['硝石','已取']
export const views:Record<number,SceneView>={
  0:{origin:{x:1008,y:13},labels:{0:['胡斐','同行'],2:box,3:box}},
  5:{origin:{x:1152,y:67},labels:{7:box,8:['凹洞','已开'],9:['书册','已取'],10:treasure,11:treasure,12:treasure,13:treasure,14:ore,15:ore,16:ore},
    patches:[
      {file:'005-yeti-west',x:917,y:532,when:s=>s[0].triggers.路过===undefined},
      {file:'005-yeti-east',x:1312,y:443,when:s=>s[6].triggers.路过===undefined},
      {file:'005-door',x:1143,y:383,when:s=>s[8].triggers.物品===undefined}
    ]},
  24:{origin:{x:963,y:-10},labels:{}},
  49:{origin:{x:1152,y:17},labels:{}},
  50:{origin:{x:963,y:-10},labels:{2:['刀谱','已取'],3:box,4:box}}
}
