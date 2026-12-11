import { useEffect, useRef, useState } from 'react'
import Icon from '../Icon.jsx'
import Badge from '../ui/Badge.jsx'
import { getNode, isTerminalNode } from '../../lib/scenarios.js'
import { scoreScamCall } from '../../lib/scoring.js'
import { t } from '../../i18n/index.js'

/**
 * Scam call simulation renderer.
 * Displays an incoming-call header and a branching chat transcript.
 * After each user reply, shows its short explanation inline; when a terminal
 * node is reached, displays the final outcome and reports the score to ScenarioShell.
 */
export default function ScamCallRenderer({ scenario, onAnswer }) {
  const startNode = getNode(scenario, scenario.startNodeId)
  const [currentNodeId, setCurrentNodeId] = useState(scenario.startNodeId)
  const [replyPath, setReplyPath] = useState([])
  const [turns, setTurns] = useState(() => [
    {
      key: `start-${startNode.id}`,
      userReply: null,
      callerText: startNode.scammerText,
      outcome: null,
    },
  ])
  const latestTurnRef = useRef(null)

  const currentNode = getNode(scenario, currentNodeId)
  const finished = isTerminalNode(currentNode)

  // After a non-terminal reply, move focus to the newest turn so keyboard and
  // screen-reader users read the explanation + next caller message before Tabbing to replies.
  useEffect(() => {
    if (turns.length > 1 && !finished) {
      latestTurnRef.current?.focus()
      latestTurnRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [turns.length, finished])

  function handleReply(reply, replyIndex) {
    if (finished) return
    const nextNode = getNode(scenario, reply.nextNodeId)
    if (!nextNode) return

    const nextIsTerminal = isTerminalNode(nextNode)
    const nextTurn = {
      key: `${turns.length}-${nextNode.id}`,
      userReply: reply,
      callerText: nextNode.scammerText,
      outcome: nextIsTerminal ? nextNode.outcome : null,
    }

    const updatedTurns = [...turns, nextTurn]
    const nextReplyPath = [...replyPath, replyIndex]
    setTurns(updatedTurns)
    setReplyPath(nextReplyPath)
    setCurrentNodeId(nextNode.id)

    if (nextIsTerminal) {
      const points = scoreScamCall(nextNode)
      const riskyReplies = updatedTurns
        .map((turn) => turn.userReply)
        .filter((r) => r && !r.isSafe)
        .map((r) => t('scamCall.mistake', { reply: r.text, explanation: r.explanation }))

      onAnswer({
        points,
        feedback: t(points > 0 ? 'scamCall.outcomeSafeFeedback' : 'scamCall.outcomeScammedFeedback'),
        mistakes: points > 0 ? [] : riskyReplies.length > 0 ? riskyReplies : [nextNode.scammerText],
        answer: { scenarioId: scenario.id, replyPath: nextReplyPath },
      })
    }
  }

  return (
    <div className="space-y-6">
      {/* Call container */}
      <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card">
        {/* Incoming call header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline bg-surface-deep px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-full border ${
                finished
                  ? currentNode.outcome === 'safe'
                    ? 'border-safe bg-safe-tint text-safe'
                    : 'border-signal bg-signal-tint text-signal'
                  : 'border-hairline-strong bg-surface-elevated text-ink'
              }`}
            >
              <Icon name="phone" className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-medium leading-tight text-ink">
                {t(finished ? 'scamCall.callEnded' : 'scamCall.incomingCall')}
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-mute">{t('scamCall.unknownCaller')}</p>
            </div>
          </div>

          {finished ? (
            currentNode.outcome === 'safe' ? (
              <Badge variant="success">
                <Icon name="check" className="size-3.5" />
                {t('scamCall.statusSafe')}
              </Badge>
            ) : (
              <Badge variant="danger">
                <Icon name="warning" className="size-3.5" />
                {t('scamCall.statusScammed')}
              </Badge>
            )
          ) : (
            <Badge variant="info">{t('scamCall.statusActive')}</Badge>
          )}
        </div>

        {/* Chat transcript */}
        <div role="log" aria-live="polite" className="space-y-6 bg-surface-card p-4 sm:p-6">
          {turns.map((turn, idx) => {
            const isLatest = idx === turns.length - 1
            return (
              <div
                key={turn.key}
                ref={isLatest && idx > 0 ? latestTurnRef : null}
                tabIndex={isLatest && idx > 0 ? -1 : undefined}
                className="space-y-4 rounded-xl focus:outline-none"
              >
                {/* User's chosen reply + immediate explanation */}
                {turn.userReply && (
                  <div className="motion-safe:animate-fade-in space-y-3">
                    <div className="flex flex-col items-end">
                      <span className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                        {t('scamCall.youLabel')}
                      </span>
                      <div className="max-w-xl rounded-xl rounded-tr-xs border border-ink/35 bg-ink-tint px-4 py-3 text-base leading-relaxed text-ink">
                        {turn.userReply.text}
                      </div>
                    </div>

                    <div
                      className={`flex gap-3 rounded-lg border border-l-4 px-3.5 py-3 text-sm leading-relaxed sm:text-base ${
                        turn.userReply.isSafe
                          ? 'border-safe/40 border-l-safe bg-safe-tint text-body'
                          : 'border-signal/45 border-l-signal bg-signal-tint text-body'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-surface-card ${
                          turn.userReply.isSafe ? 'border-safe text-safe' : 'border-signal text-signal'
                        }`}
                      >
                        <Icon name={turn.userReply.isSafe ? 'check' : 'warning'} className="size-3" />
                      </span>
                      <p className="min-w-0">
                        <strong
                          className={`font-mono text-xs uppercase tracking-[0.04em] ${
                            turn.userReply.isSafe ? 'text-safe' : 'text-signal'
                          }`}
                        >
                          {t(turn.userReply.isSafe ? 'scamCall.safeReply' : 'scamCall.riskyReply')}:
                        </strong>{' '}
                        {turn.userReply.explanation}
                      </p>
                    </div>
                  </div>
                )}

                {/* Either a final outcome card or the caller's next message */}
                {turn.outcome ? (
                  <div
                    className={`motion-safe:animate-fade-in rounded-xl border p-4 sm:p-5 ${
                      turn.outcome === 'safe'
                        ? 'border-safe/50 bg-safe-tint text-body'
                        : 'border-signal/50 bg-signal-tint text-body'
                    }`}
                  >
                    <p
                      className={`flex items-center gap-2.5 text-lg font-medium ${
                        turn.outcome === 'safe' ? 'text-safe' : 'text-signal'
                      }`}
                    >
                      <span
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full border bg-surface-card ${
                          turn.outcome === 'safe' ? 'border-safe text-safe' : 'border-signal text-signal'
                        }`}
                      >
                        <Icon name={turn.outcome === 'safe' ? 'check' : 'close'} className="size-4" />
                      </span>
                      {t(turn.outcome === 'safe' ? 'scamCall.outcomeSafeTitle' : 'scamCall.outcomeScammedTitle')}
                    </p>
                    <p className="mt-2 text-base leading-relaxed text-body">{turn.callerText}</p>
                  </div>
                ) : (
                  <div className={`${idx > 0 ? 'motion-safe:animate-fade-in' : ''} flex flex-col items-start`}>
                    <span className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                      {t('scamCall.callerLabel')}
                    </span>
                    <div className="max-w-xl rounded-xl rounded-tl-xs border border-hairline bg-surface-elevated px-4 py-3 text-base leading-relaxed text-body">
                      {turn.callerText}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Reply choices */}
      {!finished && (
        <fieldset className="space-y-3">
          <legend className="font-display text-xl font-normal text-ink sm:text-2xl">{t('scamCall.chooseReply')}</legend>
          <div className="grid gap-3">
            {currentNode.replies.map((reply, replyIndex) => (
              <button
                key={reply.text}
                type="button"
                onClick={() => handleReply(reply, replyIndex)}
                className="flex min-h-14 w-full items-center rounded-lg border border-mute/50 bg-surface-card px-4 py-3.5 text-left text-base font-medium text-ink transition-colors hover:border-ink hover:bg-surface-elevated sm:px-5 sm:text-lg"
              >
                {reply.text}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}
