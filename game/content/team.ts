import {type State} from '../core/state.ts'
import {HU,visits} from './story.ts'

/** Farewell events: person id -> the event that sends them home. */
export const farewell:Record<number,number>={1:950,2:952,9:954,16:956,17:958,25:960,28:962,29:964,35:966,
  36:968,37:970,38:972,44:974,45:976,47:978,48:980,49:982,51:984,53:986,54:988,58:990,59:992,61:994,63:996,76:998}

/** Why a person cannot leave now, or undefined when they can. */
export function mayLeave(state:State,id:number):string|undefined{
  if(id===HU&&state.chapter<visits.length) return '还要与他一起追查阎基'
  if(!(id in farewell)) return '他自有去处'
  if(state.world) return '先到屋里再道别'
  return undefined
}
