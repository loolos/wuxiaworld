// Pictures per group in sprites/EFT, in order. The table sits in the original program; its sum
// is the number of pictures. Skill.effect picks a group. 0 heals, 30 poisons, 36 cures poison.
export const effects=[9,14,17,9,13,17,17,17,18,19,19,15,13,10,10,15,21,16,9,11,8,9,8,8,7,8,8,9,12,19,11,14,12,17,8,11,9,
  13,10,19,14,17,19,14,21,16,13,18,14,17,17,16,9]
/** File paths of one group. */
export function effectPaths(group:number):string[]{
  const first=effects.slice(0,group).reduce((a,b)=>a+b,0)
  return Array.from({length:effects[group]},(_,i)=>'sprites/EFT/'+String(first+i).padStart(4,'0')+'.png')
}
