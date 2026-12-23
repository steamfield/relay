/** Reads tasks, sections, markers and what waits for what from a Mermaid Gantt chart. */
import type { Plan } from '../../contract.js'
import type { Graph } from './flowchart.js'

/** A Gantt chart before Relay commands. Tasks are nodes, sections groups, and each `after` a link. */
export interface GanttGraph extends Graph {
  type: 'gantt'
  plan: Plan
}

/** @throws A positioned diagnostic for the first problem in the chart, its dates included. */
export function readGantt(source: string): GanttGraph {
  throw new Error('not implemented')
}
