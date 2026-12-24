import type { Metadata, Viewport } from 'next'
import '@fontsource/instrument-serif'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css'
import '@fontsource/ibm-plex-sans-arabic/latin-400.css'
import './globals.css'

export const metadata: Metadata = {
  title: 'Brace — JSON format, check and compare',
  description: 'Format and validate JSON with the real error line and column, sort keys, and compare two documents by structure.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon.svg' }
}

export const viewport: Viewport = {
  themeColor: '#F1F0EC',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" data-theme="light">
      <body>{children}</body>
    </html>
  )
}
