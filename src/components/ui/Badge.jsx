const variants = {
  success: 'border-safe/60 bg-safe-tint text-safe',
  danger: 'border-signal/70 bg-signal-tint text-signal',
  neutral: 'border-hairline-strong bg-surface-elevated text-mute',
  info: 'border-hairline-strong bg-ink-tint text-ink',
}

export default function Badge({ variant = 'neutral', children }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-normal uppercase tracking-[0.04em] ${variants[variant]}`}
    >
      {children}
    </span>
  )
}
