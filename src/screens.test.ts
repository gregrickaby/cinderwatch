import { describe, expect, it } from 'vitest'
import {
  COUNTDOWN,
  addGold,
  addSlain,
  battlefieldLabel,
  cardDeck,
  cardState,
  cardText,
  choose,
  hoverCard,
  moveCard,
  offerCards,
  pickCard,
  hoverFocus,
  MENU,
  moveFocus,
  offerContinue,
  screenKey,
  startOffer,
  resetTotals,
  addTime,
  clock,
  countdownBlocks,
  countdownLeft,
  countdownLine,
  keyHint,
  newScreen,
  newTotals,
  pressStart,
  screensOn,
  screenUp,
  setLivesLost,
  showScreen,
  takeDone,
  tickScreen,
} from './screens'
import { AMOUNT, newRewards, type RewardKey } from './rewards'

function cleared() {
  const s = newScreen()
  showScreen(s, 'cleared')
  return s
}

describe('tickScreen', () => {
  it('never continues a cleared screen with a player in command', () => {
    const s = cleared()
    for (const dt of [0, COUNTDOWN, 1000]) {
      tickScreen(s, dt, false)
      expect(s.done).toBe(false)
    }
    expect(screenUp(s)).toBe(true)
  })

  it('finishes with the AI in command at the countdown', () => {
    const s = cleared()
    tickScreen(s, 9.99, true)
    expect(s.done).toBe(false)
    tickScreen(s, 0.01, true)
    expect(s.done).toBe(true)
    expect(screenUp(s)).toBe(false)
  })

  it('finishes from small steps', () => {
    const s = cleared()
    for (let i = 0; i < 99; i++) tickScreen(s, 0.1, true)
    expect(s.done).toBe(false)
    for (let i = 0; i < 2; i++) tickScreen(s, 0.1, true)
    expect(s.done).toBe(true)
  })

  it('never completes the start screen', () => {
    for (const ai of [true, false]) {
      const s = newScreen()
      showScreen(s, 'start')
      tickScreen(s, 1000, ai)
      expect(s.done).toBe(false)
      expect(screenUp(s)).toBe(true)
    }
  })

  it('does not count time when no screen is up', () => {
    const s = newScreen()
    tickScreen(s, 5, true)
    expect(s.t).toBe(0)
  })
})

describe('pressStart and takeDone', () => {
  it('takes Start once during the countdown', () => {
    const s = cleared()
    tickScreen(s, 3, true)
    expect(pressStart(s)).toBe(true)
    expect(pressStart(s)).toBe(false)
    expect(takeDone(s)).toBe('cleared')
    expect(takeDone(s)).toBeNull()
    tickScreen(s, 20, true)
    expect(takeDone(s)).toBeNull()
    expect(pressStart(s)).toBe(false)
  })

  it('returns the kind that finished on its own', () => {
    const s = cleared()
    expect(takeDone(s)).toBeNull()
    tickScreen(s, COUNTDOWN, true)
    expect(takeDone(s)).toBe('cleared')
    expect(s.kind).toBe('none')
  })

  it('ignores Start when no screen is shown', () => {
    expect(pressStart(newScreen())).toBe(false)
  })

  it('showScreen resets a finished screen', () => {
    const s = cleared()
    tickScreen(s, 12, true)
    showScreen(s, 'start')
    expect(s.t).toBe(0)
    expect(s.done).toBe(false)
    expect(s.kind).toBe('start')
  })
})

describe('countdown', () => {
  it.each([
    [0, 10],
    [0.01, 10],
    [0.99, 10],
    [1, 9],
    [9.5, 1],
    [10, 0],
    [12, 0],
  ])('at t=%s shows %s', (t, left) => {
    const s = cleared()
    s.t = t
    expect(countdownLeft(s)).toBe(left)
    expect(countdownBlocks(s)).toBe(left)
  })
})

describe('totals', () => {
  it('starts at zero', () => {
    expect(newTotals()).toEqual({ slain: 0, livesLost: 0, gold: 0, time: 0 })
  })

  it('adds slain, gold and time', () => {
    const t = newTotals()
    addSlain(t)
    addSlain(t)
    addGold(t, 5)
    addTime(t, 1.5)
    expect(t).toMatchObject({ slain: 2, gold: 5, time: 1.5 })
  })

  it('ignores zero and negative gold and time', () => {
    const t = newTotals()
    addGold(t, 0)
    addGold(t, -4)
    addTime(t, 0)
    addTime(t, -1)
    expect(t.gold).toBe(0)
    expect(t.time).toBe(0)
  })

  it('counts lives lost, never below zero', () => {
    const t = newTotals()
    setLivesLost(t, 20, 17)
    expect(t.livesLost).toBe(3)
    setLivesLost(t, 20, 25)
    expect(t.livesLost).toBe(0)
  })
})

describe('clock', () => {
  it.each([
    [402, '6:42'],
    [59.9, '0:59'],
    [0, '0:00'],
    [3600, '60:00'],
  ])('formats %s as %s', (n, text) => {
    expect(clock(n)).toBe(text)
  })
})

describe('screensOn', () => {
  it('is on by default', () => {
    expect(screensOn(undefined, false, false)).toBe(true)
  })
  it('is off with manual or ff', () => {
    expect(screensOn(undefined, true, false)).toBe(false)
    expect(screensOn(undefined, false, true)).toBe(false)
  })
  it('screens=1 forces it on', () => {
    expect(screensOn('1', true, true)).toBe(true)
  })
  it('screens=0 forces it off', () => {
    expect(screensOn('0', false, false)).toBe(false)
  })
  it('ignores other values', () => {
    expect(screensOn('x', false, false)).toBe(true)
    expect(screensOn('x', true, false)).toBe(false)
  })
})

describe('battlefield totals and labels', () => {
  it('resets every total for a new battlefield', () => {
    const t = newTotals()
    addSlain(t)
    addGold(t, 50)
    addTime(t, 12)
    setLivesLost(t, 20, 15)
    resetTotals(t)
    expect(t).toEqual(newTotals())
  })
  it('labels a battlefield in capitals with its number', () => {
    expect(battlefieldLabel('Ashen Pass', 1)).toBe('ASHEN PASS 1')
    expect(battlefieldLabel('Frostfall', 2)).toBe('FROSTFALL 2')
  })
})

function starting(resume = () => true) {
  const s = newScreen()
  showScreen(s, 'start')
  offerContinue({ level: 2 }, resume)
  return s
}

describe('continue offer', () => {
  it('names the saved battlefield and focuses Continue', () => {
    expect(startOffer(starting())).toMatchObject({ battlefield: 3, focus: 'continue' })
  })

  it('is not there without a save or on the cleared screen', () => {
    const s = starting()
    offerContinue(null, () => true)
    expect(startOffer(s)).toBeNull()
    offerContinue({ level: 1 }, () => true)
    expect(startOffer(cleared())).toBeNull()
  })

  it.each(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'])('%s moves focus', (key) => {
    expect(moveFocus('continue', key)).toBe('start')
    expect(moveFocus('start', key)).toBe('continue')
  })

  it('other keys leave focus', () => {
    expect(moveFocus('continue', 'a')).toBe('continue')
  })

  it.each(['Enter', ' '])('"%s" presses Continue without pressing Start', (key) => {
    let resumed = 0
    const s = starting(() => ++resumed > 0)
    expect(screenKey(s, key)).toBe(true)
    expect(resumed).toBe(1)
    expect(s.done).toBe(false)
  })

  it('presses Start once focus has moved there', () => {
    let resumed = 0
    const s = starting(() => ++resumed > 0)
    expect(screenKey(s, 'Tab')).toBe(false)
    expect(screenKey(s, 'Enter')).toBe(true)
    expect(s.done).toBe(true)
    expect(resumed).toBe(0)
  })

  it('goes away when the save cannot be continued, and the screen stays', () => {
    const s = starting(() => false)
    expect(choose(s)).toBe(false)
    expect(MENU.offer).toBeNull()
    expect(screenUp(s)).toBe(true)
    expect(screenKey(s, 'ArrowLeft')).toBe(false)
    expect(screenKey(s, 'Enter')).toBe(true)
  })

  it('a pointer takes focus on arrival only', () => {
    const offer = startOffer(starting())!
    hoverFocus(offer, 'start', true)
    expect(offer.focus).toBe('start')
    offer.focus = 'continue'
    hoverFocus(offer, 'start', true)
    hoverFocus(offer, 'continue', false)
    expect(offer.focus).toBe('continue')
    hoverFocus(offer, 'start', false)
    hoverFocus(offer, 'start', true)
    expect(offer.focus).toBe('start')
  })
})

const OFFER: RewardKey[] = ['towerCost', 'damage', 'startGold']

function dealt(offer = OFFER, auto: RewardKey = 'damage') {
  const s = cleared(),
    run = { offer, pick: null as RewardKey | null, rewards: newRewards() },
    took = { command: 0 }
  offerCards(
    s,
    run,
    () => auto,
    () => took.command++,
  )
  return { s, run, took, deck: () => cardDeck(s)! }
}

describe('reward cards', () => {
  it('are not dealt without an offer, and Start works as before', () => {
    const { s } = dealt([])
    expect(cardDeck(s)).toBeNull()
    expect(pressStart(s)).toBe(true)
  })

  it('are only on a cleared screen that is up', () => {
    const { s } = dealt()
    showScreen(s, 'start')
    expect(cardDeck(s)).toBeNull()
  })

  it('hold Start until one is picked', () => {
    const { s } = dealt()
    expect(pressStart(s)).toBe(false)
    expect(choose(s)).toBe(false)
    pickCard(s, 1)
    expect(pressStart(s)).toBe(true)
  })

  it('a pick takes command, moves focus to Start and can change', () => {
    const { s, run, took, deck } = dealt()
    expect(pickCard(s, 2)).toBe(true)
    expect(run.pick).toBe('startGold')
    expect(deck().focus).toBe(3)
    expect(took.command).toBe(1)
    pickCard(s, 0)
    expect(run.pick).toBe('towerCost')
    expect(pickCard(s, 3)).toBe(false)
    expect(run.pick).toBe('towerCost')
  })

  it('a touch pick leaves nothing focused', () => {
    const { s, deck } = dealt()
    pickCard(s, 0, true)
    expect(deck().focus).toBeNull()
  })

  it.each(['Enter', ' '])('"%s" focuses, picks, then starts, one press each', (key) => {
    const { s, run } = dealt()
    expect(screenKey(s, key)).toBe(false)
    expect(run.pick).toBeNull()
    expect(screenKey(s, key)).toBe(true)
    expect(run.pick).toBe('towerCost')
    expect(s.done).toBe(false)
    expect(screenKey(s, key)).toBe(true)
    expect(s.done).toBe(true)
  })

  it('Enter on Start does nothing before a pick', () => {
    const { s, deck } = dealt()
    deck().focus = 3
    expect(screenKey(s, 'Enter')).toBe(false)
    expect(s.done).toBe(false)
  })

  it.each(['ArrowRight', 'ArrowDown', 'Tab'])('%s moves forward round the cards', (key) => {
    expect(moveCard(null, key, 3)).toBe(0)
    expect(moveCard(0, key, 3)).toBe(1)
    expect(moveCard(2, key, 3)).toBe(3)
    expect(moveCard(3, key, 3)).toBe(0)
  })

  it.each(['ArrowLeft', 'ArrowUp', 'ShiftTab'])('%s moves back', (key) => {
    expect(moveCard(null, key, 3)).toBe(0)
    expect(moveCard(0, key, 3)).toBe(3)
    expect(moveCard(3, key, 3)).toBe(2)
  })

  it('other keys leave focus', () => {
    const { s, deck } = dealt()
    screenKey(s, 'a')
    expect(deck().focus).toBeNull()
    screenKey(s, 'ArrowRight')
    screenKey(s, 'ArrowRight')
    expect(deck().focus).toBe(1)
  })

  it('a pointer takes focus on arrival only', () => {
    const { deck } = dealt()
    hoverCard(deck(), 1, true)
    expect(deck().focus).toBe(1)
    deck().focus = 3
    hoverCard(deck(), 1, true)
    hoverCard(deck(), 0, false)
    expect(deck().focus).toBe(3)
    hoverCard(deck(), 1, false)
    hoverCard(deck(), 1, true)
    expect(deck().focus).toBe(1)
  })

  it('have a state each', () => {
    const { s, deck } = dealt()
    expect(cardState(deck(), 0)).toBe('rest')
    screenKey(s, 'Tab')
    expect(cardState(deck(), 0)).toBe('focus')
    pickCard(s, 1)
    expect([0, 1, 2].map((i) => cardState(deck(), i))).toEqual(['off', 'pick', 'off'])
  })
})

describe('reward cards with the AI in command', () => {
  it('lights the pick with one second left, then finishes', () => {
    const { s, run, took } = dealt()
    tickScreen(s, COUNTDOWN - 1.01, true)
    expect(run.pick).toBeNull()
    tickScreen(s, 0.02, true)
    expect(run.pick).toBe('damage')
    expect(s.done).toBe(false)
    expect(countdownLeft(s)).toBe(1)
    tickScreen(s, 1, true)
    expect(s.done).toBe(true)
    expect(took.command).toBe(0)
  })

  it('has a pick even when one step runs out the countdown', () => {
    const { s, run } = dealt()
    tickScreen(s, COUNTDOWN + 5, true)
    expect(run.pick).toBe('damage')
    expect(s.done).toBe(true)
  })

  it('keeps the pick of a player who handed over command', () => {
    const { s, run } = dealt()
    pickCard(s, 0)
    tickScreen(s, COUNTDOWN, true)
    expect(run.pick).toBe('towerCost')
  })

  it('stops and clears its pick when a player takes command, and starts again from the top', () => {
    const { s, run } = dealt()
    tickScreen(s, 9.5, true)
    tickScreen(s, 0.1, false)
    expect(run.pick).toBeNull()
    expect(countdownLeft(s)).toBe(COUNTDOWN)
    tickScreen(s, 100, false)
    expect(s.done).toBe(false)
    tickScreen(s, 5, true)
    expect(countdownLeft(s)).toBe(5)
  })
})

describe('cardText', () => {
  const pct = (k: RewardKey) => Math.round(AMOUNT[k] * 100) + '%'
  it('shows each amount from AMOUNT', () => {
    expect(cardText('towerCost', 0, false).amount).toBe('-' + pct('towerCost'))
    expect(cardText('upgradeCost', 0, false).amount).toBe('-' + pct('upgradeCost'))
    expect(cardText('damage', 0, false).amount).toBe('+' + pct('damage'))
    expect(cardText('startGold', 0, false).amount).toBe('+' + AMOUNT.startGold)
    expect(cardText('startLives', 0, false).amount).toBe('+' + AMOUNT.startLives)
  })
  it('names the reward in two words', () => {
    expect(cardText('bounty', 0, false).name).toEqual(['BIGGER', 'BOUNTIES'])
  })
  it('counts what is owned', () => {
    expect(cardText('range', 0, false).stack).toBe('NEW')
    expect(cardText('range', 2, false).stack).toBe('OWNED ×2 → ×3')
    expect(cardText('range', 2, true).stack).toBe('NOW ×3')
  })
})

describe('countdownLine', () => {
  it('counts to the AI pick, then to the start', () => {
    const s = cleared()
    const run = {
      offer: ['damage', 'range', 'speed'] as RewardKey[],
      pick: null,
      rewards: newRewards(),
    }
    offerCards(
      s,
      run,
      () => 'damage',
      () => {},
    )
    const line = () => countdownLine(countdownLeft(s), !!(run.pick as RewardKey | null))
    expect(line()).toBe('AI PICKS IN ' + (COUNTDOWN - 1))
    tickScreen(s, COUNTDOWN - 1.5, true)
    expect(line()).toBe('AI PICKS IN 1')
    tickScreen(s, 0.5, true)
    expect(line()).toBe('STARTS IN 1')
  })
})

describe('keyHint', () => {
  const deck = (focus: number | null, pick: RewardKey | null) => ({
    run: { offer: ['damage', 'range', 'speed'] as RewardKey[], pick, rewards: newRewards() },
    auto: () => null,
    command: () => {},
    focus,
    hovered: null,
    byAi: false,
  })
  it('says nothing without a focus', () => {
    expect(keyHint(deck(null, 'damage'))).toBe('')
  })
  it('offers ENTER START only with a pick and START focused', () => {
    expect(keyHint(deck(3, 'damage'))).toContain('ENTER START')
    expect(keyHint(deck(1, 'damage'))).toContain('ENTER PICK')
    expect(keyHint(deck(3, null))).toContain('ENTER PICK')
  })
})
