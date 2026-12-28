import { playSound, preloadSound, type Recipe, type Tune } from './react-bits-sound'
import bloom from './bloom'
import crest from './crest'
import notch from './notch'
import shrug from './shrug'

// Tuned at reactbits.dev/tools/sound-lab. The numbers are the ones in its share links.
const cues = {
  press: [notch, { pitch: -1, space: 0.37, punch: -0.11, volume: -10.5 }],
  right: [bloom, { pitch: -7, tone: -0.12, length: 0.74, space: -0.46, punch: -0.43, volume: -16 }],
  wrong: [shrug, {}],
  finish: [crest, { variation: 0.36, volume: -14.5 }],
} satisfies Record<string, [Recipe, Tune]>
export type Cue = keyof typeof cues
export const play = (c: Cue) => { const [r, t] = cues[c] as [Recipe, Tune]; playSound(r, t).catch(() => {}) }
export const warm = () => { for (const [r, t] of Object.values(cues)) preloadSound(r, t) }
