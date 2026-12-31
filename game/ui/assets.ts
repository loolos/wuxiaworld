import urls from 'virtual:game-images'

const patches=import.meta.glob<string>('../content/patches/*.png',{eager:true,query:'?url',import:'default'})
const cache=new Map<string,Promise<HTMLImageElement>>()
const ready=new Map<string,HTMLImageElement>()
export const url=(path:string)=>urls[path]??patches['../content/patches/'+path+'.png']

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
export const scenePath=(id:number)=>'maps/scenes/scene_'+String(id).padStart(3,'0')+'.png'
export const warPath=(map:number)=>'maps/war/war_'+String(map).padStart(3,'0')+'.png'
export const facePath=(id:number)=>'sprites/HDGRP/'+String(id).padStart(4,'0')+'.png'
/** Sheets hold four directions per attack type: ↗ ↘ ↖ ↙. */
export function fightPaths(p:{head:number,anim:number[]},direction:number){
  const n=p.anim.find(v=>v>0)??0
  return Array.from({length:n},(_,i)=>'sprites/FIGHT'+String(p.head).padStart(3,'0')+'/'+String(direction*n+i).padStart(4,'0')+'.png')
}
