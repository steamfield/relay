/** Gathers what a page's script needs about a plan: the tasks that change a system, and where today's line goes. */
import { oneLine, type Diagram, type PlanData } from '../contract.js'
import { dateWords } from '../plan-words.js'

/** What a plan without a title is called, where a name is needed. */
const untitled = 'Plan'

function todayIn({ plan, layouts: { wide, compact } }: Diagram): PlanData['today'] {
  if (plan!.today === false || plan!.without) return undefined
  const { first, last, left, right } = wide.plan!
  return { first, last, wide: [left, right], compact: [compact.plan!.left, compact.plan!.right] }
}

/** Returns the data for a plan's script, or undefined when the script would have nothing to do. */
export function planData(view: Diagram): PlanData | undefined {
  const plan = view.plan!
  const today = todayIn(view)
  const tasks = plan.tasks.flatMap((task, i) => {
    if (!task.changes) return []
    const { view: target, parts, place, paths } = task.changes
    return [{
      id: task.id,
      name: oneLine(view.nodes[i].label),
      when: dateWords(task, plan),
      view: target,
      parts,
      ...(place !== undefined && { place }),
      paths: paths.map(({ path }) => path),
    }]
  })
  if (!today && !tasks.length) return undefined
  const title = view.title === untitled ? '' : view.title
  return { version: 1, path: view.path, title, ...(today && { today }), tasks }
}
