import {
  NAME_LENGTH,
  fetchBoard,
  makesTopTen,
  postScore,
  validateName,
  type Entry,
} from './leaderboard'
import { rowsFor, statusFor } from './leaderboard-rows'
import css from './leaderboard-view.module.css'

let board: Entry[] | null = null
let topBtn: HTMLDivElement
let formCard: HTMLDialogElement
let panelCard: HTMLDialogElement
let input: HTMLInputElement
let msg: HTMLParagraphElement
let saveBtn: HTMLButtonElement
let formWave = 0
let titleShown = false

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string | undefined,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  e.className = cls ?? ''
  if (text !== undefined) e.textContent = text
  return e
}

function button(label: string, cls: string | undefined, onClick: () => void) {
  const b = el('button', cls, label)
  b.type = 'button'
  b.addEventListener('click', onClick)
  return b
}

function syncTopButton() {
  topBtn.hidden = !(board && titleShown)
}

export function showBoardPanel(entries: Entry[] | null = board) {
  panelCard.replaceChildren()
  panelCard.append(el('h1', css.title, 'Leaderboard'))
  const status = statusFor(entries)
  if (status !== 'ok') {
    panelCard.append(
      el('p', css.hint, status === 'offline' ? 'The board is offline.' : 'No scores yet.'),
    )
  } else {
    const list = el('ol', css.list)
    for (const r of rowsFor(entries!)) {
      const li = el('li', css.row)
      li.append(
        el('span', css.rank, String(r.rank)),
        el('span', css.name, r.name),
        el('span', css.wave, 'Wave ' + r.wave),
      )
      list.append(li)
    }
    panelCard.append(list)
  }
  const actions = el('div', css.actions)
  const close = button('Close', css.btn, () => panelCard.close())
  close.autofocus = true
  actions.append(close)
  panelCard.append(actions)
  if (!panelCard.open) panelCard.showModal()
}

async function save() {
  if (saveBtn.disabled) return
  const checked = validateName(input.value)
  if (!checked.ok) {
    msg.textContent = checked.reason
    return
  }
  saveBtn.disabled = true
  const res = await postScore(checked.name, formWave)
  saveBtn.disabled = false
  if (!res.ok) {
    msg.textContent = res.reason
    return
  }
  board = res.board
  formCard.close()
  showBoardPanel(board)
}

let entryRun = 0

export async function showNameEntry(wave: number, stillOver: () => boolean) {
  const run = ++entryRun
  if (!board) {
    board = await fetchBoard()
    syncTopButton()
    if (run !== entryRun || !stillOver()) return
  }
  if (!board || !makesTopTen(board, wave)) return
  formWave = wave
  input.value = ''
  msg.textContent = ''
  if (!formCard.open) formCard.showModal()
  input.focus()
}

export function setTitleVisible(on: boolean) {
  if (!topBtn || on === titleShown) return
  titleShown = on
  syncTopButton()
}

export function mountBoardUi() {
  const root = el('div', css.root)
  topBtn = el('div', css.top)
  topBtn.append(button('Leaderboard', css.btn, () => showBoardPanel(board)))
  topBtn.hidden = true

  formCard = el('dialog', css.card)
  formCard.setAttribute('aria-label', 'Save your score')
  input = el('input', css.input)
  input.type = 'text'
  input.maxLength = NAME_LENGTH
  input.autocomplete = 'off'
  input.setAttribute('autocapitalize', 'characters')
  input.spellcheck = false
  input.setAttribute('aria-label', 'Your name')
  msg = el('p', css.msg)
  msg.setAttribute('role', 'status')
  saveBtn = button('Save', [css.btn, css.primary].join(' '), () => void save())
  const actions = el('div', css.actions)
  actions.append(
    saveBtn,
    button('Skip', css.btn, () => {
      formCard.close()
      showBoardPanel(board)
    }),
  )
  formCard.append(
    el('h1', css.title, 'You made the top 10'),
    el('p', css.hint, 'Enter ' + NAME_LENGTH + ' letters'),
    input,
    msg,
    actions,
  )

  panelCard = el('dialog', css.card)
  panelCard.setAttribute('aria-label', 'Leaderboard')

  root.append(topBtn, formCard, panelCard)

  for (const ev of [
    'keydown',
    'keyup',
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
    'wheel',
    'contextmenu',
  ])
    root.addEventListener(ev, (e) => e.stopPropagation())
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void save()
  })
  document.body.append(root)

  void fetchBoard().then((b) => {
    board = b
    syncTopButton()
  })
}
