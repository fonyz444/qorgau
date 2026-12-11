import scenariosEn from '../data/scenarios.json' with { type: 'json' }
import scenariosKk from '../data/scenarios.kk.json' with { type: 'json' }
import scenariosRu from '../data/scenarios.ru.json' with { type: 'json' }
export { getNode, isTerminalNode } from './scenarioGraph.js'

const SCENARIOS_BY_LOCALE = {
  en: scenariosEn,
  kk: scenariosKk,
  ru: scenariosRu,
}

/** All bundled scenarios for one locale ("kk" | "ru" | "en"). */
export function getScenariosByLocale(locale = 'kk') {
  return SCENARIOS_BY_LOCALE[locale] ?? scenariosEn
}

/** All scenarios of one type ("phishing" | "fake-website" | "scam-call"), in file order. */
export function getScenariosByType(type, locale = 'en') {
  return getScenariosByLocale(locale).filter((scenario) => scenario.type === type)
}
