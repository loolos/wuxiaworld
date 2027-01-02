declare module 'virtual:game-data' {
  /** `grids` and `fields` arrive separately, see loadGrids() in ui/assets.ts. */
  const data:import('./core/types').GameData
  export default data
}
declare module 'virtual:game-images' {
  const images:Record<string,string>
  export default images
}
declare module 'virtual:game-atlases' {
  const atlases:Record<number,{tiles:number[][],index:Record<string,number>}>
  export default atlases
}
