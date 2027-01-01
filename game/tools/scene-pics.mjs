// Lists the scene tiles that scripts put in place later: opened chests, people who appear,
// opened doors, animation frames. The initial grids do not contain them.
//   node tools/scene-pics.mjs      writes maps/grids/script_pics.json  {scene: [picid // 2, ...]}
import {writeFileSync} from 'node:fs'
import {data,places,where} from './trace.mjs'

const wanted=new Map()
const add=(scene,pic)=>{
  if(scene<0||scene>83||pic<=0) return
  if(!wanted.has(scene)) wanted.set(scene,new Set())
  wanted.get(scene).add(pic>>1)
}
const range=(scene,from,to)=>{if(from>0) for(let p=from;p<=to;p+=2) add(scene,p)}
for(const event of places.keys()) for(const here of new Set(where(event).map(w=>w.scene)))
  for(const [op,...a] of data.events[event]){
    const scene=a[0]===-2?here:a[0]
    // The three picture fields are current, last and first frame.
    if(op===3){a.slice(7,10).forEach(p=>add(scene,p));range(scene,a[9],a[8])}
    if(op===17&&a[1]<3) add(scene,a[4])
    if(op===38&&a[1]<3) add(scene,a[3])
    if(op===27) range(here,a[1],a[2])
    if(op===44){range(here,a[1],a[2]);range(here,a[4],a[5])}
  }
const out=Object.fromEntries([...wanted].sort((a,b)=>a[0]-b[0]).map(([scene,pics])=>[scene,[...pics].sort((a,b)=>a-b)]))
writeFileSync(new URL('../../maps/grids/script_pics.json',import.meta.url),JSON.stringify(out)+'\n')
console.log(wanted.size+' scenes, '+[...wanted.values()].reduce((n,s)=>n+s.size,0)+' tiles')
