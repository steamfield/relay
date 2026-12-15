/** Read the canonical examples as an external reader would, independent of their evaluator. */
import assert from 'node:assert/strict'

/** Validate the facts the moderator asks about at the documented instants. */
export function scenario(name, ms, { nodes, messages, caption }) {
  if (name === 'rr') {
    const locks = [nodes.mini.lock, nodes.linux.lock, nodes.spare.lock]
    if (ms === 350) assert.deepEqual(locks, ['Free', 'Free', 'Free'])
    if (ms === 3200) {
      assert.deepEqual(locks, Array(3).fill('Held by Agent 1'))
      assert.deepEqual(
        [nodes.linux.state, nodes.two.state, nodes.three.state, nodes.four.state],
        ['done', 'waiting', 'waiting', 'idle'],
      )
    }
    if (ms === 7700) assert.deepEqual(locks, ['Free', 'Free', 'Free'])
    if (ms === 14800) {
      assert.equal(nodes.mini.lock, 'Held by Agent 2')
      assert.equal(nodes.three.state, 'waiting')
      assert.match(messages, /Agent 3 → m4-mini · Locked \(blocked\)/)
    }
    if (ms === 18000) assert.deepEqual(locks, ['Held by Agent 2', 'Held by Agent 3', 'Held by Agent 4'])
  }
  if (name === 'foreman' && [7100, 7800, 11600, 12300, 14900].includes(ms)) {
    const work = ms < 12300 ? 'waiting' : 'running'
    assert.deepEqual(
      [nodes.consoleJob.state, nodes.commands.state, nodes.checks.state],
      ['running', work, 'running'],
    )
    assert.deepEqual(nodes.board.rows, [
      ['site-console', 'running'],
      ['site-commands', work],
      ['site-e2e', 'running'],
    ])
    if (ms === 7800) assert.equal(nodes.board.detail, 'Question held')
    if (ms === 11600) assert.equal(nodes.board.detail, 'Answer received')
  }
  if (name === 'billing') {
    if (ms === 7100) assert.deepEqual([nodes.writer.state, nodes.archive.lock], ['done', 'Held by PDF worker'])
    if (ms === 7800) {
      assert.deepEqual(
        [nodes.archive.lock, nodes.archive.detail, nodes.audit.state, nodes.receipt.detail],
        ['Free', 'Stored', 'waiting', 'Missing audit record'],
      )
      assert.match(messages, /Audit service → Receipt service · Busy \(blocked\)/)
    }
    if (ms === 12300) {
      assert.equal(nodes.ready.state, 'done')
      assert.doesNotMatch(messages, /PDF worker/)
      assert.match(caption, /Only the audit service retries/)
    }
  }
}
