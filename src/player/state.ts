/** Plays a state diagram. A page loads this file only when it has a state diagram with a story. */
import { stateScene } from '../payload/state-scene.js'
import { states } from '../render/state.js'
import type { Playable } from './playable.js'

/** How the player draws and checks a state diagram. */
export const state: Playable = { draw: states, scene: stateScene }
