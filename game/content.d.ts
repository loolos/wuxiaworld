declare module 'virtual:game-data' {
  const data:import('./core/types').GameData
  export default data
}
declare module 'virtual:game-images' {
  const images:Record<string,string>
  export default images
}
