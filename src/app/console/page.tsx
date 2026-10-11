import type { Metadata } from 'next'
import { ConsoleShell } from '@/components/console/ConsoleShell'

export const metadata: Metadata = {
  title: 'Console — IntelliGIS Marine',
}

export default function ConsolePage() {
  return <ConsoleShell />
}
