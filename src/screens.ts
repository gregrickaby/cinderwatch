export type ScreenKind = 'none' | 'start' | 'cleared'

export const COUNTDOWN = 10

export interface Screen {
  kind: ScreenKind
  t: number
  done: boolean
}

export function newScreen(): Screen {
  return { kind: 'none', t: 0, done: false }
}

export const SCREEN: Screen = newScreen()

export const SCREEN_CFG = { on: false }

export function screensOn(flag: string | undefined, manual: boolean, ff: boolean): boolean {
  if (flag === '1') return true
  if (flag === '0') return false
  return !manual && !ff
}

export function showScreen(s: Screen, kind: 'start' | 'cleared'): void {
  s.kind = kind
  s.t = 0
  s.done = false
}

export function screenUp(s: Screen): boolean {
  return s.kind !== 'none' && !s.done
}

export function tickScreen(s: Screen, dt: number, aiInCommand: boolean): void {
  if (!screenUp(s)) return
  s.t += dt
  if (s.kind === 'cleared' && aiInCommand && s.t >= COUNTDOWN) s.done = true
}

export function pressStart(s: Screen): boolean {
  if (!screenUp(s)) return false
  s.done = true
  return true
}

export type Choice = 'continue' | 'start'

/** A saved run on the start screen. */
export interface Offer {
  battlefield: number
  focus: Choice
  hovered: Choice | null
  resume: () => boolean
}

export const MENU: { offer: Offer | null } = { offer: null }

export function offerContinue(save: { level: number } | null, resume: () => boolean): void {
  MENU.offer = save && { battlefield: save.level + 1, focus: 'continue', hovered: null, resume }
}

/** The saved run, while the start screen offers it. */
export function startOffer(s: Screen): Offer | null {
  return screenUp(s) && s.kind === 'start' ? MENU.offer : null
}

const FOCUS_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab']

export function moveFocus(focus: Choice, key: string): Choice {
  if (!FOCUS_KEYS.includes(key)) return focus
  return focus === 'continue' ? 'start' : 'continue'
}

/** A pointer arriving on a button takes the focus. One that stays there does not take it back. */
export function hoverFocus(offer: Offer, choice: Choice, over: boolean): void {
  if (over && offer.hovered !== choice) {
    offer.focus = offer.hovered = choice
  } else if (!over && offer.hovered === choice) offer.hovered = null
}

/** Presses a button, the focused one by default. Gives false if nothing happened. */
export function choose(s: Screen, choice?: Choice): boolean {
  const offer = startOffer(s)
  if (offer && (choice ?? offer.focus) === 'continue') {
    if (offer.resume()) return true
    MENU.offer = null
    return false
  }
  return pressStart(s)
}

/** A key on a start or cleared screen. Gives true when it pressed a button. */
export function screenKey(s: Screen, key: string): boolean {
  if (key === 'Enter' || key === ' ') return choose(s)
  const offer = startOffer(s)
  if (offer) offer.focus = moveFocus(offer.focus, key)
  return false
}

export function takeDone(s: Screen): ScreenKind | null {
  if (!s.done) return null
  const kind = s.kind
  s.kind = 'none'
  s.done = false
  return kind
}

export function countdownLeft(s: Screen): number {
  return Math.max(0, Math.ceil(COUNTDOWN - s.t))
}

export function countdownBlocks(s: Screen): number {
  return Math.min(COUNTDOWN, countdownLeft(s))
}

export interface Totals {
  slain: number
  livesLost: number
  gold: number
  time: number
}

export function newTotals(): Totals {
  return { slain: 0, livesLost: 0, gold: 0, time: 0 }
}

export const TOTALS: Totals = newTotals()

export function resetTotals(t: Totals): void {
  Object.assign(t, newTotals())
}

export function battlefieldLabel(name: string, n: number): string {
  return name.toUpperCase() + ' ' + n
}

export function addSlain(t: Totals): void {
  t.slain++
}

export function addGold(t: Totals, n: number): void {
  if (n > 0) t.gold += n
}

export function addTime(t: Totals, dt: number): void {
  if (dt > 0) t.time += dt
}

export function setLivesLost(t: Totals, maxLives: number, lives: number): void {
  t.livesLost = Math.max(0, maxLives - lives)
}

export function clock(seconds: number): string {
  const total = Math.floor(seconds)
  const m = Math.floor(total / 60)
  const sec = String(total % 60).padStart(2, '0')
  return `${m}:${sec}`
}
