import { AMOUNT, type RewardKey, type Rewards } from './rewards'

export type ScreenKind = 'none' | 'start' | 'cleared'

export const COUNTDOWN = 10

export interface Screen {
  kind: ScreenKind
  t: number
  done: boolean
  /** The reward cards of a cleared screen. Null without an offer. */
  deck: Deck | null
}

/** The part of the game state the cards read and pick into. */
export interface RewardRun {
  offer: RewardKey[]
  pick: RewardKey | null
  rewards: Rewards
}

export interface Deck {
  run: RewardRun
  /** The pick when the AI is in command. */
  auto: () => RewardKey | null
  /** Gives a player command. */
  command: () => void
  /** A card, or START after the last one. Null shows no focus. */
  focus: number | null
  hovered: number | null
  byAi: boolean
}

const FOCUS_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'ShiftTab']

export function newScreen(): Screen {
  return { kind: 'none', t: 0, done: false, deck: null }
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
  s.deck = null
}

export function offerCards(
  s: Screen,
  run: RewardRun,
  auto: Deck['auto'],
  command: Deck['command'],
): void {
  if (run.offer.length) s.deck = { run, auto, command, focus: null, hovered: null, byAi: false }
}

export function screenUp(s: Screen): boolean {
  return s.kind !== 'none' && !s.done
}

export function tickScreen(s: Screen, dt: number, aiInCommand: boolean): void {
  if (!screenUp(s)) return
  s.t += dt
  if (s.kind !== 'cleared') return
  if (s.deck) tickDeck(s, s.deck, aiInCommand)
  if (aiInCommand && s.t >= COUNTDOWN) s.done = true
}

// A player stops the countdown. The AI picks with one second left, if nobody has.
function tickDeck(s: Screen, deck: Deck, aiInCommand: boolean): void {
  if (!aiInCommand) {
    s.t = 0
    if (deck.byAi) deck.run.pick = null
    deck.byAi = false
  } else if (!deck.run.pick && s.t >= COUNTDOWN - 1) {
    deck.run.pick = deck.auto()
    deck.byAi = true
  }
}

/** The cards, while a cleared screen shows them. */
export function cardDeck(s: Screen): Deck | null {
  return screenUp(s) && s.kind === 'cleared' ? s.deck : null
}

/** A player takes a card. A tap leaves no focus; other picks move it to START. */
export function pickCard(s: Screen, i: number, touch = false): boolean {
  const deck = cardDeck(s),
    key = deck?.run.offer[i]
  if (!deck || !key) return false
  deck.command()
  deck.run.pick = key
  deck.byAi = false
  deck.focus = touch ? null : deck.run.offer.length
  return true
}

const BACK_KEYS = ['ArrowLeft', 'ArrowUp', 'ShiftTab']

export function moveCard(focus: number | null, key: string, cards: number): number | null {
  if (!FOCUS_KEYS.includes(key)) return focus
  if (focus === null) return 0
  const n = cards + 1
  return (focus + (BACK_KEYS.includes(key) ? n - 1 : 1)) % n
}

export function hoverCard(deck: Deck, i: number, over: boolean): void {
  if (over && deck.hovered !== i) deck.focus = deck.hovered = i
  else if (!over && deck.hovered === i) deck.hovered = null
}

export type CardState = 'rest' | 'focus' | 'pick' | 'off'

export function cardState(deck: Deck, i: number): CardState {
  const { pick, offer } = deck.run
  if (pick === offer[i]) return 'pick'
  if (deck.focus === i) return 'focus'
  return pick ? 'off' : 'rest'
}

const CARD_NAMES: Record<RewardKey, [string, string]> = {
  towerCost: ['CHEAPER', 'TOWERS'],
  upgradeCost: ['CHEAPER', 'UPGRADES'],
  damage: ['MORE', 'DAMAGE'],
  range: ['MORE', 'RANGE'],
  speed: ['FASTER', 'ATTACKS'],
  startGold: ['STARTING', 'GOLD'],
  startLives: ['STARTING', 'LIVES'],
  bounty: ['BIGGER', 'BOUNTIES'],
}

export function cardText(key: RewardKey, owned: number, picked: boolean) {
  const sign = key === 'towerCost' || key === 'upgradeCost' ? '-' : '+',
    flat = key === 'startGold' || key === 'startLives',
    amount = sign + (flat ? AMOUNT[key] : Math.round(AMOUNT[key] * 100) + '%'),
    more = owned ? `OWNED ×${owned} → ×${owned + 1}` : 'NEW'
  return { name: CARD_NAMES[key], amount, stack: picked ? 'NOW ×' + (owned + 1) : more }
}

export function pressStart(s: Screen): boolean {
  if (!screenUp(s) || (cardDeck(s) && !s.deck!.run.pick)) return false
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
  const deck = cardDeck(s)
  if (deck) return cardKey(s, deck, key)
  if (key === 'Enter' || key === ' ') return choose(s)
  const offer = startOffer(s)
  if (offer) offer.focus = moveFocus(offer.focus, key)
  return false
}

// With nothing focused, the first press only shows the focus, so one press never picks blind.
function cardKey(s: Screen, deck: Deck, key: string): boolean {
  const cards = deck.run.offer.length
  if (key !== 'Enter' && key !== ' ') deck.focus = moveCard(deck.focus, key, cards)
  else if (deck.focus === null) deck.focus = 0
  else return deck.focus < cards ? pickCard(s, deck.focus) : pressStart(s)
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

/** What the AI's countdown says: the seconds to its pick, then to the start. */
export function countdownLine(left: number, picked: boolean): string {
  return picked ? 'STARTS IN ' + left : 'AI PICKS IN ' + Math.max(0, left - 1)
}

/** The keys that work on the cards, once something is focused. */
export function keyHint(deck: Deck): string {
  if (deck.focus === null) return ''
  if (deck.focus !== deck.run.offer.length) return '←→ MOVE   ENTER PICK'
  // On START without a pick, Enter does nothing.
  return deck.run.pick ? 'ENTER START   ←→ CHANGE PICK' : '←→ MOVE'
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
