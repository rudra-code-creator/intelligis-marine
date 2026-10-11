import type { ScenarioRuntime } from './execute'
import { surgeRuntime } from './scenarios/surge'
import { sitingRuntime } from './scenarios/siting'
import { darkRuntime, loiterRuntime, portRuntime } from './scenarios/vessels'
import type { IntentKind } from './types'

export function runtimeFor(kind: IntentKind): ScenarioRuntime {
  switch (kind) {
    case 'surge':
      return surgeRuntime
    case 'siting':
      return sitingRuntime
    case 'loitering':
      return loiterRuntime
    case 'port':
      return portRuntime
    case 'dark':
      return darkRuntime
    default: {
      const exhaustive: never = kind
      return exhaustive
    }
  }
}
