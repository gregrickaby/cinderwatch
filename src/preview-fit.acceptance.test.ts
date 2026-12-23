import { describe, expect, it, vi } from 'vitest'
import { fitPreview, previewFit, wavePreview } from './waves'
import type { WaveEntry } from './types'

const queueOf = (...types: string[]) => types.map((type, t): WaveEntry => ({ t, type }))
const measurer = () => vi.fn<(str: string) => number>((str) => str.length * 6)
const fresh = (queue: WaveEntry[], maxW: number) => fitPreview(wavePreview(queue), measurer(), maxW)

describe('cached preview fit', () => {
  it('returns the same fit for the same queue and width without measuring again', () => {
    const queue = queueOf('giant', 'rat', 'rat', 'skel', 'bat')
    const measure = measurer()
    const first = previewFit(queue, measure, 240)
    expect(first).toEqual(fresh(queue, 240))
    const calls = measure.mock.calls.length
    expect(previewFit(queue, measure, 240)).toBe(first)
    expect(measure).toHaveBeenCalledTimes(calls)
  })

  it('fits the same queue again for another width', () => {
    const queue = queueOf('giant', 'rat', 'rat', 'skel', 'bat')
    const measure = measurer()
    const wide = previewFit(queue, measure, 240)
    const narrow = previewFit(queue, measure, 60)
    expect(narrow).toEqual(fresh(queue, 60))
    expect(narrow).not.toEqual(wide)
    expect(previewFit(queue, measure, 240)).toEqual(wide)
  })

  it('fits a new queue at the same width', () => {
    const measure = measurer()
    const before = previewFit(queueOf('giant', 'rat', 'rat'), measure, 240)
    const queue = queueOf('skel', 'bat', 'bat')
    const after = previewFit(queue, measure, 240)
    expect(after).toEqual(fresh(queue, 240))
    expect(after).not.toEqual(before)
  })
})
