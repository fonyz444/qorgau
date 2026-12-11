import crypto from 'node:crypto'
import { GenerateScenarioRequestSchema } from '../../src/lib/aiSchemas.js'
import { FakeWebsiteScenarioSchema, PhishingScenarioSchema, ScenarioSchema } from '../../src/lib/schemas.js'
import { requireUser } from '../_lib/auth.js'
import { generateStructured, LOCALE_NAMES } from '../_lib/gemini.js'
import { handle, HttpError, json, parseJsonBody } from '../_lib/http.js'
import { enforceAiRateLimit } from '../_lib/rateLimit.js'
import { adminClient } from '../_lib/supabase.js'

const TOPIC_DESCRIPTIONS = {
  bank: 'Kazakhstan online banking / card security alert / deposit bonus (fictionalized bank security or look-alike domain)',
  egov: 'Government portal / social benefit / tax refund / utility compensation (fictionalized eGov / 1414 theme)',
  delivery: 'Parcel delivery / customs fee / marketplace courier order in Almaty (fictionalized courier or postal fee)',
  prize: 'Giveaway / loyalty bonus draw / fake investment dividend payout in tenge (₸)',
}

function buildPhishingPrompt(topic, locale) {
  const language = LOCALE_NAMES[locale] || LOCALE_NAMES.kk
  return `You are an educational cybersecurity scenario designer for QORGAU (Almaty, Kazakhstan).
Create ONE realistic, fresh phishing simulation scenario ("type": "phishing") about: ${TOPIC_DESCRIPTIONS[topic]}.

STRICT REQUIREMENTS:
- Write all text fields ("title", "message", "options[].text", "options[].explanation", "tips") strictly in ${language}.
- Use tenge (₸) for any currency amounts and realistic Kazakhstan context.
- "linkText" MUST be a clearly fictional look-alike domain (e.g. ending in ".verify-kz.net", ".pay-portal.online", ".claim-bonus.shop") — never a real live phishing site.
- "channel" must be either "sms" or "email".
- "options" MUST contain EXACTLY 3 choices:
  * Exactly ONE option must have "isCorrect": true (reporting to official support / verifying independently in the official app).
  * Exactly TWO options must have "isCorrect": false (one dangerous click/comply option, and one passive ignore option explaining why reporting is better).
- "tips" MUST contain EXACTLY 3 concise, practical protection rules.`
}

function buildFakeWebsitePrompt(topic, locale) {
  const language = LOCALE_NAMES[locale] || LOCALE_NAMES.kk
  return `You are an educational cybersecurity scenario designer for QORGAU (Almaty, Kazakhstan).
Create ONE realistic fake-website inspection scenario ("type": "fake-website") about: ${TOPIC_DESCRIPTIONS[topic]}.

STRICT REQUIREMENTS:
- Write all human-readable fields ("title", "pageTitle", "elements[].label", "elements[].content", "elements[].explanation", "tips") strictly in ${language} (except "url" and "elements[0].content" which are the URL).
- "url" MUST be a fictional look-alike domain (without https:// prefix, e.g. "portal-egov.kz-claim.net/payout").
- "elements" MUST contain 7 or 8 items in this EXACT structural convention:
  1. First element MUST have "id": "address-url" (with "content" equal to "url", and "isSuspicious": true explaining the look-alike domain).
  2. Second element MUST have "id": "address-https". If "hasHttps" is false, set "isSuspicious": true (unencrypted login/payment page). If "hasHttps" is true, set "isSuspicious": false (explaining that scammers also get free HTTPS certificates, so HTTPS alone is not a red flag nor proof of legitimacy).
  3. Remaining 5 or 6 elements MUST use ID prefixes from this list so the UI styles them properly: "header-logo", "notice-urgent", "text-headline", "field-login", "field-card", "button-submit", "footer-info".
- Include between 3 and 5 suspicious elements ("isSuspicious": true, such as fake domain, missing HTTPS, artificial urgency countdown, asking for CVV/card to receive money, or intentional typo) AND at least 2 safe/neutral elements ("isSuspicious": false, such as copied logo, standard login field, or copied footer) so the user must think carefully without flagging everything.
- "tips" MUST contain EXACTLY 3 concise protection rules.`
}

function normalizeGeneratedScenario(raw, simulationId) {
  const id = `ai-${simulationId}-${crypto.randomUUID().slice(0, 8)}`

  if (simulationId === 'phishing') {
    const options = raw.options.slice(0, 3)
    const correctCount = options.filter((o) => o.isCorrect).length
    if (correctCount !== 1) {
      throw new HttpError(502, 'ai_invalid_scenario', 'Generated phishing scenario did not have exactly 1 correct option')
    }
    return ScenarioSchema.parse({
      ...raw,
      id,
      type: 'phishing',
      options,
      tips: raw.tips.slice(0, 3),
    })
  }

  // Ensure address-url and address-https exist and match hasHttps/url
  const hasUrl = raw.elements.some((el) => el.id === 'address-url')
  const hasHttpsEl = raw.elements.some((el) => el.id === 'address-https')
  if (!hasUrl || !hasHttpsEl) {
    throw new HttpError(502, 'ai_invalid_scenario', 'Generated website scenario missed reserved address bar elements')
  }
  const suspiciousCount = raw.elements.filter((el) => el.isSuspicious).length
  if (suspiciousCount < 2 || suspiciousCount >= raw.elements.length) {
    throw new HttpError(502, 'ai_invalid_scenario', 'Generated website scenario must mix suspicious and safe elements')
  }

  return ScenarioSchema.parse({
    ...raw,
    id,
    type: 'fake-website',
    tips: raw.tips.slice(0, 3),
  })
}

export async function POST(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const body = GenerateScenarioRequestSchema.parse(await parseJsonBody(request))
    await enforceAiRateLimit(user.id, 'generate_scenario')

    const isPhishing = body.simulationId === 'phishing'
    const targetSchema = isPhishing ? PhishingScenarioSchema : FakeWebsiteScenarioSchema
    const systemInstruction = isPhishing
      ? buildPhishingPrompt(body.topic, body.locale)
      : buildFakeWebsitePrompt(body.topic, body.locale)

    const rawGenerated = await generateStructured({
      systemInstruction,
      contents: `Generate a new ${body.simulationId} training scenario on topic "${body.topic}" in locale "${body.locale}".`,
      zodSchema: targetSchema,
      temperature: 0.75,
    })

    const scenario = normalizeGeneratedScenario(rawGenerated, body.simulationId)

    // Persist as an AI-generated draft in public.scenarios (content always includes 'en' key to satisfy DB check constraint).
    const contentPayload =
      body.locale === 'en' ? { en: scenario } : { en: scenario, [body.locale]: scenario }

    const { error: insertError } = await adminClient().from('scenarios').insert({
      id: scenario.id,
      simulation_id: body.simulationId,
      source: 'ai_generated',
      status: 'draft',
      content: contentPayload,
      created_by: user.id,
    })

    if (insertError) {
      console.error('[api/ai/generate-scenario] failed to persist draft scenario:', insertError)
      throw insertError
    }

    return json(201, { scenario })
  })
}
