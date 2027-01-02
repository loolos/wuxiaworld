import urls from 'virtual:game-images'
import gridsUrl from '../../maps/grids/scenes.dat?url'
import fieldsUrl from '../../maps/grids/wars.dat?url'

const cache=new Map<string,Promise<HTMLImageElement>>()
const ready=new Map<string,HTMLImageElement>()
export const url=(path:string)=>urls[path]

/** Loads each image once. A failed download may be retried. */
export function load(path:string):Promise<HTMLImageElement>{
  let job=cache.get(path)
  if(!job){
    const source=url(path)
    if(!source) return Promise.reject(Error('未打包的图片 '+path))
    const image=new Image()
    image.src=source
    job=image.decode().then(()=>{ready.set(path,image);return image})
    job.catch(()=>cache.delete(path))
    cache.set(path,job)
  }
  return job
}
export const loadAll=(paths:string[])=>Promise.all(paths.map(load))
/** Only for images that a finished load() has promised. */
export const image=(path:string)=>ready.get(path)
/** All scene and battlefield grids, 140 KB together, needed before anything can walk or be drawn. */
export async function loadGrids():Promise<{grids:Int16Array,fields:Int16Array}>{
  const [grids,fields]=await Promise.all([gridsUrl,fieldsUrl].map(async url=>{
    const response=await fetch(url)
    if(!response.ok) throw Error('场景数据下载失败 '+response.status)
    return new Int16Array(await new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  }))
  return {grids,fields}
}
export const scenePath=(id:number)=>'game/content/scenes/scene_'+String(id).padStart(3,'0')+'.png'
export const warPath=(map:number)=>'maps/war/war_'+String(map).padStart(3,'0')+'.png'
export const facePath=(id:number)=>'sprites/HDGRP/'+String(id).padStart(4,'0')+'.png'
export const itemPath=(id:number)=>'sprites/MMAP/'+(3501+id)+'.png'
/** Sheets hold four directions per attack type: ↗ ↘ ↖ ↙. */
export function fightPaths(p:{head:number,anim:number[]},direction:number){
  const n=p.anim.find(v=>v>0)??0
  return Array.from({length:n},(_,i)=>'sprites/FIGHT'+String(p.head).padStart(3,'0')+'/'+String(direction*n+i).padStart(4,'0')+'.png')
}
