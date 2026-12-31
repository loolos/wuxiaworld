import mapUrl from '../content/world/map.dat?url'
import atlasUrl from '../content/world/atlas.png?url'
import atlas from '../content/world/atlas.json'
import {parseWorld,type WorldMap} from '../core/worldmap.ts'

export type WorldAssets={map:WorldMap,atlas:HTMLImageElement,tiles:number[][],boat:number}

let job:Promise<WorldAssets>|undefined
/** Downloads once; a failed load can be retried. */
export function loadWorld():Promise<WorldAssets>{
  if(!job){
    job=(async()=>{
      const [mapResponse,atlasResponse]=await Promise.all([fetch(mapUrl),fetch(atlasUrl)])
      if(!mapResponse.ok) throw new Error('加载大地图失败：'+mapResponse.status)
      if(!atlasResponse.ok) throw new Error('加载大地图合集失败：'+atlasResponse.status)
      const raw=await new Response(mapResponse.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      const image=new Image()
      image.src=atlasUrl
      await image.decode()
      return {map:parseWorld(raw),atlas:image,tiles:atlas.tiles,boat:atlas.boat}
    })()
    job.catch(()=>{job=undefined})
  }
  return job
}
