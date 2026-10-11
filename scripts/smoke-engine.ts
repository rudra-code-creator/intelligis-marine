import { planQueryLocally, SUGGESTIONS } from '../src/lib/engine'
import { executePlan } from '../src/lib/engine/execute'
import { runtimeFor } from '../src/lib/engine/runtime'

async function main() {
  for (const q of [...SUGGESTIONS, '哪些船只在白海豚保护区徘徊超过3小时？', '盐田港泊位利用率如何？']) {
    const p = planQueryLocally(q)
    if (!p.ok) {
      console.log('NO INTENT:', q)
      continue
    }
    console.log(`\n[${p.intent.kind}] ${q}\n  params=${JSON.stringify(p.intent.params)}\n  nodes=${p.plan.nodes.map((n) => n.op + (n.inserted ? '*' : '')).join(' → ')}`)
    p.checks.forEach((c) => console.log(`  ${c.status.padEnd(5)} ${c.label}: ${c.detail}`))
    if (p.intent.kind === 'surge' || p.intent.kind === 'siting') continue
    const r = await executePlan(p.plan, p.checks, runtimeFor(p.intent.kind))
    r.steps.forEach((s) => console.log(`    ${s.op.padEnd(16)} ${s.ms.toFixed(1)}ms  ${s.summary}`))
    console.log('  =>', r.narrative)
    console.log('  metrics', r.metrics.map((m) => `${m.label}: ${m.value}`).join(' | '), ' conf', r.confidence.value.toFixed(2))
  }
}

main()
