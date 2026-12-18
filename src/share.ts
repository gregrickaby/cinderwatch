export type ShareResult = 'native' | 'shared' | 'canceled' | 'copied' | 'failed'

export interface CinderShare {
  postMessage: (payload: string) => void
}

declare global {
  interface Window {
    cinderShare?: CinderShare
  }
}

async function copy(payload: string): Promise<ShareResult> {
  try {
    await navigator.clipboard.writeText(payload)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export function sendShare(text: string, url: string): Promise<ShareResult> {
  const payload = text + ' ' + url
  if (window.cinderShare) {
    try {
      window.cinderShare.postMessage(payload)
      return Promise.resolve('native')
    } catch {
      return Promise.resolve('failed')
    }
  }
  if (typeof navigator.share === 'function') {
    let sheet: Promise<void>
    try {
      sheet = navigator.share({ text, url })
    } catch {
      return copy(payload)
    }
    return sheet.then(
      (): ShareResult => 'shared',
      (e: unknown) =>
        e instanceof DOMException && e.name === 'AbortError' ? 'canceled' : copy(payload),
    )
  }
  return copy(payload)
}
