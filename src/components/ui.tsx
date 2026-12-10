import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

// Componentes base do Tönus. Cores sempre pelos tokens de src/index.css,
// para o tema escuro funcionar sem mudar os componentes.

type ButtonVariant = 'primary' | 'dark' | 'secondary' | 'ghost'
type ButtonSize = 'lg' | 'md' | 'sm'

const buttonVariant: Record<ButtonVariant, string> = {
  primary: 'bg-lime text-on-lime',
  dark: 'bg-inverse text-on-inverse',
  secondary: 'bg-surface text-ink border border-ink',
  ghost: 'bg-transparent text-ink',
}

const buttonSize: Record<ButtonSize, string> = {
  lg: 'h-14 px-5 text-xl',
  md: 'h-11 px-4 text-lg',
  sm: 'h-9 px-3 text-base',
}

export function Button({
  variant = 'primary',
  size = 'lg',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return (
    <button
      className={`inline-flex w-full items-center justify-center gap-2 rounded-md font-display font-bold uppercase tracking-wide transition active:translate-y-px disabled:opacity-40 ${buttonVariant[variant]} ${buttonSize[size]} ${className}`}
      {...props}
    />
  )
}

export function TextButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`text-sm font-semibold text-lilac-strong underline-offset-4 active:underline ${className}`}
      {...props}
    />
  )
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-14 w-full rounded-md border border-line bg-surface px-4 text-base text-ink outline-none placeholder:text-muted focus:border-ink focus:ring-2 focus:ring-lime ${className}`}
      {...props}
    />
  )
}

type CardTone = 'plain' | 'inverse' | 'lime' | 'lilac'

const cardTone: Record<CardTone, string> = {
  plain: 'bg-surface text-ink border border-line',
  inverse: 'bg-inverse text-on-inverse',
  lime: 'bg-lime text-on-lime',
  lilac: 'bg-lilac text-on-lilac',
}

export function Card({ tone = 'plain', className = '', children }: { tone?: CardTone; className?: string; children: ReactNode }) {
  return <div className={`rounded-lg p-4 ${cardTone[tone]} ${className}`}>{children}</div>
}

// Rótulo pequeno em caixa alta (títulos de seção, legendas de números)
export function Label({ className = '', children }: { className?: string; children: ReactNode }) {
  return <p className={`text-xs font-semibold uppercase tracking-wider ${className}`}>{children}</p>
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between">
      <h2 className="text-2xl">{title}</h2>
      {action}
    </div>
  )
}

// Número grande com legenda (kcal, refeições)
export function Stat({ label, value, unit, className = '' }: { label: string; value: string; unit?: string; className?: string }) {
  return (
    <div className={className}>
      <Label className="opacity-70">{label}</Label>
      <p className="mt-1 font-display text-4xl font-bold leading-none">
        {value}
        {unit && <span className="ml-1 text-xl font-semibold opacity-70">{unit}</span>}
      </p>
    </div>
  )
}

// Etiqueta curta de status (Feita, Pulada, Atrasada)
type TagTone = 'lime' | 'lilac' | 'ink' | 'muted' | 'danger'

const tagTone: Record<TagTone, string> = {
  lime: 'bg-lime text-on-lime',
  lilac: 'bg-lilac text-on-lilac',
  ink: 'bg-inverse text-on-inverse',
  muted: 'bg-surface-2 text-muted',
  danger: 'border border-danger text-danger',
}

export function Tag({ tone = 'muted', className = '', children }: { tone?: TagTone; className?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex h-6 shrink-0 items-center rounded-sm px-2 text-xs font-bold uppercase tracking-wider ${tagTone[tone]} ${className}`}>
      {children}
    </span>
  )
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-md border border-line bg-surface p-3 font-mono text-xs text-ink outline-none placeholder:text-muted focus:border-ink focus:ring-2 focus:ring-lime ${className}`}
      {...props}
    />
  )
}

// Interruptor liga/desliga
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-sm transition ${checked ? 'bg-lime' : 'bg-surface-2 ring-1 ring-inset ring-line'}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-sm transition-all ${checked ? 'left-6 bg-inverse' : 'left-1 bg-muted'}`} />
    </button>
  )
}
