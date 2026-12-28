import { playSound, type Recipe } from './react-bits-sound'
import ding from './ding'
import finale from './finale'
import keycap from './keycap'
import shrug from './shrug'

const cues = { press: keycap, right: ding, wrong: shrug, finish: finale } satisfies Record<string, Recipe>
export type Cue = keyof typeof cues
export const play = (c: Cue) => { playSound(cues[c]).catch(() => {}) }
