import { afterEach, describe, expect, it, vi } from 'vitest'
import { sendShare } from './share'

const abort = () => new DOMException('canceled', 'AbortError')

function setup(nav: Record<string, unknown>, cinderShare?: unknown) {
  vi.stubGlobal('window', { cinderShare })
  vi.stubGlobal('navigator', nav)
}

describe('sendShare', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('posts a plain string to the native bridge first', async () => {
    const postMessage = vi.fn<(p: string) => void>()
    const share = vi.fn<() => void>()
    setup({ share }, { postMessage })
    expect(await sendShare('Hi', 'https://x.test/')).toBe('native')
    expect(postMessage).toHaveBeenCalledWith('Hi https://x.test/')
    expect(share).not.toHaveBeenCalled()
  })
  it('falls back to navigator.share when the native bridge throws', async () => {
    const share = vi.fn<(d: { text: string; url: string }) => Promise<void>>().mockResolvedValue()
    const bridge = {
      postMessage: () => {
        throw new Error('no')
      },
    }
    setup({ share }, bridge)
    expect(await sendShare('Hi', 'u')).toBe('shared')
    expect(share).toHaveBeenCalledWith({ text: 'Hi', url: 'u' })
  })
  it('falls back to the clipboard when the native bridge throws and share is missing', async () => {
    const writeText = vi.fn<(t: string) => Promise<void>>().mockResolvedValue()
    const bridge = {
      postMessage: () => {
        throw new Error('no')
      },
    }
    setup({ clipboard: { writeText } }, bridge)
    expect(await sendShare('Hi', 'u')).toBe('copied')
    expect(writeText).toHaveBeenCalledWith('Hi u')
  })
  it('calls navigator.share synchronously with text and url', async () => {
    const share = vi.fn<(d: { text: string; url: string }) => Promise<void>>().mockResolvedValue()
    setup({ share })
    const p = sendShare('Hi', 'https://x.test/')
    expect(share).toHaveBeenCalledWith({ text: 'Hi', url: 'https://x.test/' })
    expect(await p).toBe('shared')
  })
  it('stays silent when the sheet is canceled and does not copy', async () => {
    const writeText = vi.fn<(t: string) => void>()
    setup({
      share: vi.fn<() => Promise<void>>().mockRejectedValue(abort()),
      clipboard: { writeText },
    })
    expect(await sendShare('Hi', 'u')).toBe('canceled')
    expect(writeText).not.toHaveBeenCalled()
  })
  it('copies when share rejects for another reason', async () => {
    const writeText = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    setup({
      share: vi
        .fn<() => Promise<void>>()
        .mockRejectedValue(new DOMException('no', 'NotAllowedError')),
      clipboard: { writeText },
    })
    expect(await sendShare('Hi', 'u')).toBe('copied')
    expect(writeText).toHaveBeenCalledWith('Hi u')
  })
  it('copies when share throws', async () => {
    const writeText = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    setup({
      share: () => {
        throw new TypeError('bad')
      },
      clipboard: { writeText },
    })
    expect(await sendShare('Hi', 'u')).toBe('copied')
  })
  it('copies when share is missing', async () => {
    const writeText = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    setup({ clipboard: { writeText } })
    expect(await sendShare('Hi', 'u')).toBe('copied')
    expect(writeText).toHaveBeenCalledWith('Hi u')
  })
  it('fails when the copy is refused', async () => {
    setup({
      clipboard: { writeText: vi.fn<() => Promise<void>>().mockRejectedValue(new Error('no')) },
    })
    expect(await sendShare('Hi', 'u')).toBe('failed')
  })
  it('fails when the clipboard is missing', async () => {
    setup({})
    expect(await sendShare('Hi', 'u')).toBe('failed')
  })
})
