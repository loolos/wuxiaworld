import type {Slot} from './types'

export const SCENE_SIZE=64
/** Extra rows below the screen: the tallest tree reaches 169 pixels, raised by up to 41. */
export const SCENE_BELOW=24
const FRAME_MS=120
export const animated=({anim:[,last,first]}:Slot)=>first>0&&last>first
/** Picid that a slot shows at a time. Animations pause on their first frame for `delay` steps. */
export function picture({anim}:Slot,ms:number):number{
  const [current,last,first,delay]=anim
  // Scripts may pose a figure outside its usual loop.
  if(!(first>0&&last>first)||current<first||current>last) return current
  const frames=(last-first>>1)+1
  const step=Math.floor(ms/FRAME_MS)%(frames+Math.max(0,delay))
  return first+2*(step<frames?step:0)
}
