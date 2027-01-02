import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {defineConfig} from 'vite'
import {atlases,loadData,imagePaths} from './build/data.mjs'

const root=fileURLToPath(new URL('..',import.meta.url)).replaceAll('\\','/')
function gameContent(){
  return {
    name:'game-content',
    resolveId:id=>id.startsWith('virtual:game-')?'\0'+id:undefined,
    load(id){
      const playable=JSON.parse(readFileSync(new URL('./content/playable.json',import.meta.url)))
      const table=value=>'export default JSON.parse('+JSON.stringify(JSON.stringify(value))+')'
      if(id==='\0virtual:game-data'){
        // The grids are far smaller as a compressed file, see ui/assets.ts.
        const {grids,fields,...data}=loadData()
        return table(data)
      }
      if(id==='\0virtual:game-atlases') return table(atlases(playable))
      if(id==='\0virtual:game-images'){
        const paths=imagePaths(loadData(),playable)
        return paths.map((p,i)=>`import i${i} from ${JSON.stringify(root+p+'?url')}`).join('\n')+
          '\nexport default {'+paths.map((p,i)=>JSON.stringify(p)+':i'+i).join(',')+'}'
      }
    }
  }
}
export default defineConfig({plugins:[gameContent()],server:{fs:{allow:[root]}},build:{assetsInlineLimit:file=>{const m=/\/MMAP\/(\d+)\.png$/.exec(file);return !!m&&+m[1]>=2501&&+m[1]<=2528},chunkSizeWarningLimit:1500}})
