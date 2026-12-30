// Standalone public demo. Do not import the local asset loader here.
import {defineConfig} from 'vite'

const svg=(w,h,body)=>'data:image/svg+xml;base64,'+Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`
).toString('base64')
function traveler(color,flip=false,stride=0){
  return `<ellipse cx="16" cy="43" rx="14" ry="4" fill="#426478" opacity=".3"/>
  <g transform="${flip?'translate(32 0) scale(-1 1)':''}">
  <path d="M12 30l${-stride} 12m8-12l${stride} 12" stroke="#252437" stroke-width="5"/>
  <path d="M11 15h11l7 22-12-3-13 3z" fill="${color}" stroke="#233745"/>
  <path d="M10 16l11 12M9 26h15" stroke="#f4c274" stroke-width="2"/>
  <circle cx="17" cy="11" r="8" fill="#ffcf98"/>
  <path d="M7 20V9Q9-3 23 5l4 4-12 1-3 9z" fill="#1c2b36"/>
  <circle cx="22" cy="12" r="1"/><circle cx="12" cy="4" r="4" fill="#253646"/></g>`
}
const frames={}
for(let i=0;i<28;i++){
  frames[2501+i]={xoff:16,yoff:43,url:svg(32,48,traveler('#b43e32',i>=7&&i<21,[0,2,4,2,0,-2,-4][i%7]))}
}
for(const i of [0,1]) frames['face'+i]={url:svg(32,48,traveler(i?'#216565':'#b43e32',!!i))}
const chest='<rect x="-12" y="-15" width="24" height="15" rx="3" fill="#884622" stroke="#422b20"/><path d="M-12-9H12M0-12V-5" stroke="#ffc468" stroke-width="3"/>'
const map=svg(2160,1160,`
<defs>
 <pattern id="snow" width="72" height="36" patternUnits="userSpaceOnUse">
 <rect width="72" height="36" fill="#e1edf0"/><path d="M0 18L36 0 72 18 36 36Z" fill="#dbe9ee"/>
 <circle cx="12" cy="6" r="2" fill="white"/></pattern>
 <g id="pine"><ellipse rx="25" ry="9" fill="#a9c5cd"/><path d="M0 0V-30" stroke="#544034" stroke-width="7"/>
 <path d="M0-82L-26-12H26Z" fill="#285459"/><path d="M0-85L-21-35 0-42 21-35Z" fill="#faffff"/></g>
</defs>
<rect width="100%" height="100%" fill="url(#snow)"/>
<path d="M-20 932L1116 364 1720 666" fill="none" stroke="#c3d6dc" stroke-width="48"/>
${Array.from({length:85},(_,i)=>`<use href="#pine" x="${(i*379)%2160}" y="${(i*157)%1160}"/>`).join('')}
<g transform="translate(945 255)">
<path d="M0 0H212V55H0Z" fill="#854337"/><path d="M20 0V55M100 0V55M193 0V55" stroke="#4c3030" stroke-width="10"/>
<path d="M-32 0Q15-9 40-45H172Q196-9 244 0Z" fill="#28424a" stroke="#fff" stroke-width="8"/>
<rect x="72" y="-26" width="68" height="24" fill="#192d34"/><text x="82" y="-9" fill="#ffdc8c">雪松驿</text>
<g fill="#cc442c"><circle cx="12" cy="13" r="10"/><circle cx="201" cy="13" r="10"/></g></g>
<g transform="translate(1082 357)">${traveler('#216565',true)}</g>
<g transform="translate(648 445)">${chest}</g><g transform="translate(558 490)">${chest}</g>`)
const talk=['客官，山口刚落了雪。','驿路还能走吗？','沿着松林往西南走，路边有两只木箱。','里面装着什么？','干粮和盘缠，都是给过路人备的。','多谢指路。','雪深路滑，慢些走。','想在雪地里比试几招吗？']
const line=n=>({op:1,args:[n,1-n%2]})
const change=(next,frame)=>({op:3,args:[-2,-2,-2,-2,next,-2,-2,frame,-2,-2,-2,-2,-2]})
const loot=(id,count)=>[change(-1,2468),{op:2,args:[id,count]}]
const events={1:[...Array.from({length:7},(_,i)=>line(i)),change(2,-2)],2:[line(7),{op:5,args:[]}],13:loot(0,3),832:loot(1,150)}
const slots=[[0,24,19,1],[2,14,34,13],[3,14,39,832]].map(([slot,x,y,id])=>({
  slot,x,y,block:1,triggers:{空格:id},anim:[0]
}))
const data={npc:'驿使',map,frames,events,talk,items:['干粮','铜钱'],scene:{slots}}
export default defineConfig({
  base:'./',publicDir:false,build:{outDir:'pages-dist'},
  define:{GAME:JSON.stringify(data)},
  plugins:[{name:'public-title',transformIndexHtml(html){
    return html.replaceAll('胡斐居','雪松驿').replace('雪山飞狐','雪夜问路')
  }}]
})
