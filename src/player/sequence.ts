/** Plays a sequence. A page loads this file only when it has one. */
import { sequenceScene } from '../payload/sequence-scene.js'
import { conversation } from '../render/sequence.js'
import type { Playable } from './playable.js'

/** How the player draws and checks a sequence. */
export const sequence: Playable = { draw: conversation, scene: sequenceScene }
