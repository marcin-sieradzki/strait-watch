import './globals.css'
import '@mylder/perron/perron.css'
import '@ui-sdk/core/web.css'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { THEME_SCRIPT } from '../src/theme/theme.ts'

export const metadata: Metadata = {
  title: 'Strait Watch',
  description: 'A live 3D view of ship traffic in Danish waters.',
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // THEME_SCRIPT sets `data-theme` (Perron's light or dark tokens) before the first paint, so the
    // server's markup and the browser's differ on it by design.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* oxlint-disable-next-line react/no-danger -- a fixed script of ours, run before paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
