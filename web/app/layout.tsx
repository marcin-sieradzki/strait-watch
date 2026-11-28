import '@mylder/perron/perron.css'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Providers } from '../src/screens/Providers.tsx'

export const metadata: Metadata = {
  title: 'Strait Watch',
  description: 'A live 3D view of ship traffic in Danish waters.',
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Always Perron's dark theme, whatever the OS theme: the panels sit over a dark map. On <html>,
    // so Perron's popups and sheets, which render at the end of <body>, take it too.
    <html lang="en" data-theme="dark">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
