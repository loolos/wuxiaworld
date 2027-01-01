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
  24:{labels:{}},
  49:{labels:{}},
  50:{labels:{1:['阎基','阎基'],2:['刀谱','已取'],3:box,4:box},people:[1]}
}
