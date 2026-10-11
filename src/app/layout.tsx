import type { Metadata } from 'next'
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google'
import 'maplibre-gl/dist/maplibre-gl.css'
import './globals.css'
import { THEME_BOOT_SCRIPT } from '@/lib/theme-boot'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const display = Space_Grotesk({ subsets: ['latin'], variable: '--font-space' })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jet' })

export const metadata: Metadata = {
  title: 'IntelliGIS Marine — AI-powered marine spatial intelligence',
  description: 'Ask the ocean a question in plain language. A spatial reasoning engine fuses satellite, AIS, buoy and oceanographic data into verifiable marine analysis in seconds.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${inter.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans" suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}
