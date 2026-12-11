import PhishingRenderer from './PhishingRenderer.jsx'
import FakeWebsiteRenderer from './FakeWebsiteRenderer.jsx'
import ScamCallRenderer from './ScamCallRenderer.jsx'

/**
 * Maps a scenario type to the component that renders it inside ScenarioShell.
 */
export const RENDERERS = {
  phishing: PhishingRenderer,
  'fake-website': FakeWebsiteRenderer,
  'scam-call': ScamCallRenderer,
}
