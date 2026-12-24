// Runs browser check cases side by side. Each case must launch its own Chrome and close it.

export type Case = [tag: string, run: () => Promise<string[]>]

/** Runs the cases `width` at a time and gives [tag, failures] in the order given. A case that throws fails under its own tag. */
export async function inParallel(cases: Case[], width = 4) {
  const results: [string, string[]][] = []
  let next = 0
  const worker = async () => {
    while (next < cases.length) {
      const i = next++,
        [tag, run] = cases[i]!
      try {
        results[i] = [tag, await run()]
      } catch (e) {
        results[i] = [tag, [e instanceof Error ? e.message : String(e)]]
      }
    }
  }
  await Promise.all(Array.from({ length: width }, worker))
  return results
}
