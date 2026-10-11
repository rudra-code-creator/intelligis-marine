import { NextResponse } from 'next/server'
import { ensureRelay, relaySnapshot } from '@/lib/live/ais-relay'

export async function GET(req: Request) {
  const since = Number(new URL(req.url).searchParams.get('since') ?? 0)
  ensureRelay()
  return NextResponse.json(relaySnapshot(Number.isFinite(since) && since > 0 ? since : 0), { headers: { 'Cache-Control': 'no-store' } })
}
