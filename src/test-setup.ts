const g = globalThis as Record<string, unknown>
g.window = globalThis
g.location = { hash: '' }
g.matchMedia = () => ({ matches: false, addEventListener() {} })
