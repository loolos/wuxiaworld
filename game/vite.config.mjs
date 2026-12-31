import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {defineConfig} from 'vite'
import {loadData,imagePaths} from './build/data.mjs'

const root=fileURLToPath(new URL('..',import.meta.url)).replaceAll('\\','/')
function gameContent(){
  return {
    name:'game-content',
    resolveId:id=>id.startsWith('virtual:game-')?'\0'+id:undefined,
    load(id){
      if(id==='\0virtual:game-data') return 'export default JSON.parse('+JSON.stringify(JSON.stringify(loadData()))+')'
      if(id==='\0virtual:game-images'){
        const playable=JSON.parse(readFileSync(new URL('./content/playable.json',import.meta.url)))
        const paths=imagePaths(loadData(),playable)
        return paths.map((p,i)=>`import i${i} from ${JSON.stringify(root+p+'?url')}`).join('\n')+
          '\nexport default {'+paths.map((p,i)=>JSON.stringify(p)+':i'+i).join(',')+'}'
      }
    }
  }
}
export default defineConfig({plugins:[gameContent()],server:{fs:{allow:[root]}},build:{assetsInlineLimit:file=>file.includes('/MMAP/'),chunkSizeWarningLimit:1500}})
