/** Text over the slots of a playable scene. The second entry shows once nothing is left to trigger. */
export type SceneView={
  labels:Record<number,[string,string]>
  /** Slots that are people: their label sits above the head, and they talk. */
  people?:number[]
}
const box:[string,string]=['木箱','已取']
const treasure:[string,string]=['宝箱','已取']
const ore:[string,string]=['硝石','已取']
export const views:Record<number,SceneView>={
  0:{labels:{0:['胡斐','同行'],2:box,3:box},people:[0]},
  5:{labels:{7:box,8:['凹洞','已开'],9:['书册','已取'],10:treasure,11:treasure,12:treasure,13:treasure,14:ore,15:ore,16:ore}},
  24:{labels:{8:['苗人凤','苗人凤'],10:['柜子','已取']},people:[8]},
  49:{labels:{0:['蓝花','已取'],2:['程灵素','同行'],3:['药柜','已取']},people:[2]},
  50:{labels:{1:['阎基','阎基'],2:['刀谱','已取'],3:box,4:box},people:[1]},
  59:{labels:{0:['田伯光','同行'],1:box},people:[0]},
  64:{labels:{0:['南賢','南賢'],1:['柜子','已取'],2:['镜子','镜子']},people:[0]},
  79:{labels:{0:['刀孔','已插'],1:['刀孔','已插'],2:treasure,3:treasure,4:ore,5:ore,6:ore}}
}
