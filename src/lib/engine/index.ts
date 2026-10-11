import { parseQuery } from './parser'
import { synthesizePlan, validatePlan } from './plan'
import type { Intent, IntentKind, Plan, ValidationCheck } from './types'

export interface PlanResponse {
  ok: true
  intent: Intent
  plan: Plan
  checks: ValidationCheck[]
  planningMs: number
}

export interface PlanFailure {
  ok: false
  message: string
  suggestions: string[]
}

export const CAPABILITIES: Record<IntentKind, string> = {
  surge: 'Coastal storm-surge & sea-level-rise exposure',
  siting: 'Offshore wind / marine ranching site selection',
  loitering: 'Vessel loitering inside marine protected areas',
  port: 'Berth utilisation & anchorage congestion',
  dark: 'Dark-vessel (AIS gap) detection',
}

export const SUGGESTIONS = [
  'Which berths and coastal assets are exposed to a 1-in-100-year storm surge under +0.5 m sea level rise?',
  'Rank candidate offshore wind sites by wind resource, water depth, shipping density and ecological constraint.',
  'Show me every vessel that loitered inside the marine protected area for more than two hours last month.',
  'What was berth utilisation and anchorage waiting time at Yantian last week?',
  'Which vessels went dark for more than 3 hours in the last 24 hours?',
]

export function planFromIntent(intent: Intent, started = Date.now()): PlanResponse {
  const { plan, checks } = validatePlan(synthesizePlan(intent))
  return { ok: true, intent, plan, checks, planningMs: Date.now() - started }
}

export function planQueryLocally(query: string): PlanResponse | PlanFailure {
  const started = Date.now()
  const intent = parseQuery(query)
  if (!intent) {
    return { ok: false, message: 'That question is outside the R1 operator library. Try one of the supported marine analyses:', suggestions: SUGGESTIONS }
  }
  return planFromIntent(intent, started)
}
