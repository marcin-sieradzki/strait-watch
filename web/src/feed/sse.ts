/**
 * A Server-Sent Events parser (the WHATWG event-stream format) fed text as it arrives, in chunks
 * that may split lines anywhere. Unlike `EventSource`, it reports comment lines, which is how the
 * worker's heartbeat (`: ping`) arrives.
 */
export type SseParser = { push(chunk: string): void }

export function createSseParser({
  onEvent,
  onComment,
}: {
  /** A dispatched event: its name (`message` when unnamed) and its data lines joined. */
  onEvent: (event: string, data: string) => void
  /** A comment line, without its leading colon and space. */
  onComment: (text: string) => void
}): SseParser {
  let buffer = ''
  let event = ''
  let data: string[] = []

  const line = (text: string) => {
    if (text === '') {
      if (data.length > 0) onEvent(event || 'message', data.join('\n'))
      event = ''
      data = []
      return
    }
    if (text.startsWith(':')) {
      onComment(text.slice(1).trimStart())
      return
    }
    const colon = text.indexOf(':')
    const field = colon === -1 ? text : text.slice(0, colon)
    let value = colon === -1 ? '' : text.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'event') event = value
    else if (field === 'data') data.push(value)
    // `id` and `retry` are not used: the Feed Client reconnects on its own schedule.
  }

  return {
    push(chunk) {
      buffer += chunk
      for (;;) {
        const end = buffer.search(/\r\n|\r|\n/)
        if (end === -1) return
        // A lone \r at the end of a chunk may be the first half of \r\n; wait for the next chunk.
        if (buffer[end] === '\r' && end === buffer.length - 1) return
        const breakLength = buffer.startsWith('\r\n', end) ? 2 : 1
        line(buffer.slice(0, end))
        buffer = buffer.slice(end + breakLength)
      }
    },
  }
}
