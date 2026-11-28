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
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
