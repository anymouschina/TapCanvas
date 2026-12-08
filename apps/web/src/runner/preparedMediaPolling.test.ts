import type { Node } from '@xyflow/react'
import { describe, expect, it } from 'vitest'
import {
  hasPendingManualMediaNodesInList,
  pickRoundRobinBatch,
} from './preparedMediaPolling'

describe('pickRoundRobinBatch', () => {
  it('caps concurrent dispatches and rotates fairly across candidates', () => {
    const candidates = ['n1', 'n2', 'n3', 'n4', 'n5']
    const inFlight = new Set<string>()

    const round1 = pickRoundRobinBatch(candidates, inFlight, 0, 2)
    expect(round1).toEqual({ selected: ['n1', 'n2'], nextCursor: 2 })

    inFlight.add('n1')
    const round2 = pickRoundRobinBatch(candidates, inFlight, round1.nextCursor, 2)
    expect(round2).toEqual({ selected: ['n3'], nextCursor: 3 })

    inFlight.clear()
    const round3 = pickRoundRobinBatch(candidates, inFlight, round2.nextCursor, 2)
    expect(round3).toEqual({ selected: ['n4', 'n5'], nextCursor: 0 })
  })

  it('returns empty batch when all concurrency slots are occupied', () => {
    const batch = pickRoundRobinBatch(['a', 'b', 'c'], new Set(['a', 'b']), 1, 2)
    expect(batch).toEqual({ selected: [], nextCursor: 1 })
  })
})

describe('hasPendingManualMediaNodesInList', () => {
  it('detects manually queued/running image and video nodes and ignores idle or workflow-owned nodes', () => {
    const idleNodes: Node[] = [
      { id: 'i1', position: { x: 0, y: 0 }, data: { kind: 'image', status: 'success', imageTaskId: 't1' } },
      { id: 'v1', position: { x: 0, y: 0 }, data: { kind: 'video', status: 'idle', videoTaskId: 't2' } },
    ]
    expect(hasPendingManualMediaNodesInList(idleNodes)).toBe(false)

    const runningImage: Node[] = [
      ...idleNodes,
      { id: 'i2', position: { x: 0, y: 0 }, data: { kind: 'image', status: 'running', imageTaskId: 't3' } },
    ]
    expect(hasPendingManualMediaNodesInList(runningImage)).toBe(true)

    const queuedVideo: Node[] = [
      ...idleNodes,
      { id: 'v2', position: { x: 0, y: 0 }, data: { kind: 'video', status: 'queued', videoTaskId: 't4' } },
    ]
    expect(hasPendingManualMediaNodesInList(queuedVideo)).toBe(true)
  })
})
