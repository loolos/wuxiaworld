// The third book, 鴛鴦刀 (157): two blades, one in each of two places, then the cave.
import {slotsOf,type State} from '../core/state.ts'
import type {GameData} from '../core/types'

/** How many of the fourteen books (items 144 to 157) are in hand. */
export const owned=(state:State)=>[...state.bag.keys()].filter(id=>id>=144&&id<=157).length

/** Next destination for the 鴛鴦刀 chain, or undefined when the book is in hand. */
export function blades(state:State,data:GameData):number|undefined{
  const slots=slotsOf(state,data,79)
  if(state.bag.has(157)||slots[2].triggers.空格===undefined) return undefined
  // Inserted means the blade hole no longer takes an item.
  if(!state.bag.has(187)&&slots[0].triggers.物品!==undefined) return 59
  if(!state.bag.has(188)&&slots[1].triggers.物品!==undefined) return 5
  return 79
}
