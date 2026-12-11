import { Link } from 'react-router-dom'

const base =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-base font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40'

const variants = {
  primary: 'bg-primary text-primary-on hover:bg-surface-light active:bg-surface-light/90',
  secondary: 'border border-hairline-strong bg-surface-elevated text-ink hover:border-mute hover:bg-ink-tint',
  danger: 'border border-signal/70 bg-signal-tint text-signal hover:border-signal hover:bg-signal/25',
}

/**
 * Shared button. Renders a router <Link> when `to` is given, otherwise a <button>.
 */
export default function Button({ to, variant = 'primary', className = '', type = 'button', children, ...rest }) {
  const classes = `${base} ${variants[variant]} ${className}`

  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {children}
      </Link>
    )
  }

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  )
}
