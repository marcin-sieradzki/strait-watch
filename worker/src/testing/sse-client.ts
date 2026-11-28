/** One SSE block as a browser's EventSource would see it, or a comment line such as the heartbeat. */
export type SseFrame =
  { kind: 'event'; event: string; data: unknown } | { kind: 'comment'; text: string }

/** Opens an SSE stream with fetch and hands back its frames one at a time. */
export async function openStream(url: string, headers: Record<string, string> = {}) {
  const controller = new AbortController()
  const res = await fetch(url, { headers, signal: controller.signal })
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  const queue: SseFrame[] = []

  const parseBlock = (block: string) => {
    let event = 'message'
    const data: string[] = []
    for (const line of block.split('\n')) {
      if (line.startsWith(':')) queue.push({ kind: 'comment', text: line.slice(1).trim() })
      else if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
    }
    if (data.length > 0) queue.push({ kind: 'event', event, data: JSON.parse(data.join('\n')) })
  }

  return {
    status: res.status,
    headers: res.headers,
    /** The next frame, waiting for the server to write it. */
    async next(): Promise<SseFrame> {
      while (queue.length === 0) {
        const { value, done } = await reader.read()
        if (done) throw new Error('stream ended')
        buffer += value
        let end
        while ((end = buffer.indexOf('\n\n')) !== -1) {
          parseBlock(buffer.slice(0, end))
          buffer = buffer.slice(end + 2)
        }
      }
      return queue.shift()!
    },
    close: () => controller.abort(),
  }
}
