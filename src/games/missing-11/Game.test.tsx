import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type { GameProps } from '../ui.ts'
import type { Player } from './data.ts'
import type { PlatformAction } from '../types.ts'
import { logic, type Action, type Puzzle, type State } from './logic.ts'
import { Game } from './Game.tsx'

const ctx = { now: 0, startedAt: 0, deadline: null }
const p = (slot: Player['slot'], shirt: number, shirtName: string, nameKo: string, extra: Partial<Player> = {}): Player => ({
  slot, shirt, shirtName, nameKo, captain: false, goals: 0, hint: { kind: 'club', name: 'Arsenal' }, ...extra,
})
const P: Puzzle = {
  key: 't-home',
  match: {
    id: 't', date: '2002-05-31', comp: '월드컵', stage: '조별리그', homeGoals: 0, awayGoals: 1, note: '',
    homeName: '프랑스', awayName: '세네갈', homeKit: ['#002cd6', '#ffffff'], awayKit: ['#ffffff', '#00853f'],
  },
  side: 'home',
  formation: '4-4-2',
  players: [
    p('GK', 16, 'BARTHEZ', '파비앵 바르테즈', { hint: { kind: 'nation', iso: 'fr', name: '프랑스' } }),
    p('RB', 15, 'THURAM', '릴리앙 튀람'),
    p('RCB', 18, 'LEBOEUF', '프랑크 르뵈프'),
    p('LCB', 8, 'DESAILLY', '마르셀 드사이', { captain: true }),
    p('LB', 3, 'LIZARAZU', '비셴테 리사라수'),
    p('RM', 11, 'WILTORD', '실뱅 윌토르'),
    p('RCM', 4, 'VIEIRA', '파트리크 비에라'),
    p('LCM', 17, 'PETIT', '에마뉘엘 프티'),
    p('LM', 6, 'DJORKAEFF', '유리 조르카에프'),
    p('RF', 12, 'HENRY', '티에리 앙리', { goals: 2 }),
    p('LF', 20, "D'TREZE-GUET", '다비드 트레제게'),
  ],
}

function run(...actions: (Action | PlatformAction)[]): State {
  let s = logic.initState(P, ctx)
  for (const a of actions) {
    const r = logic.apply(P, s, a, ctx)
    if ('error' in r) throw new Error(r.error)
    s = r.state
  }
  return s
}

function props(over: Partial<GameProps> = {}): GameProps {
  return {
    publicState: logic.publicState(run()), finished: false, score: null, busy: false, error: null,
    onAction: vi.fn(), remainingMs: null, ...over,
  }
}

const shirtBtn = (n: number) => screen.getByRole('button', { name: new RegExp(`^${n}번 `) })

describe('missing-11 Game', () => {
  test('경기장: 등번호 11개, 이름 모양, 시도 수, 주장·득점', () => {
    const s = run({ type: 'guess', slot: 1, word: 'ABCDEF' }, { type: 'guess', slot: 1, word: 'THURAN' })
    render(<Game {...props({ publicState: logic.publicState(s) })} />)
    const pitch = screen.getByRole('list', { name: '선발 11명' })
    expect(within(pitch).getAllByRole('button')).toHaveLength(11)
    for (const n of [16, 15, 18, 8, 3, 11, 4, 17, 6, 12, 20]) expect(shirtBtn(n)).toBeInTheDocument()
    expect(within(shirtBtn(16)).getByText('•••••••')).toBeInTheDocument()
    expect(within(shirtBtn(20)).getByText("•'•••••-••••")).toBeInTheDocument()
    expect(within(shirtBtn(15)).getByText('2/6')).toBeInTheDocument()
    expect(within(shirtBtn(8)).getByText('C')).toBeInTheDocument()
    expect(within(shirtBtn(12)).getByLabelText('2골')).toBeInTheDocument()
    expect(screen.getByText('0/11')).toBeInTheDocument()
    expect(screen.getByText('프랑스')).toBeInTheDocument()
    expect(screen.getByText('세네갈')).toBeInTheDocument()
  })

  test('칸을 누르면 워들 화면, 글자 수만큼 칸, 키보드로 입력 후 Enter', () => {
    const onAction = vi.fn()
    render(<Game {...props({ onAction })} />)
    fireEvent.click(shirtBtn(16))
    const rows = screen.getAllByRole('group', { name: /^시도 / })
    expect(rows).toHaveLength(6)
    expect(rows[0].querySelectorAll('.m11-box')).toHaveLength(7)
    for (const ch of 'barthez') fireEvent.keyDown(window, { key: ch })
    expect(rows[0]).toHaveTextContent('BARTHEZ')
    fireEvent.keyDown(window, { key: 'Backspace' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(onAction).not.toHaveBeenCalled()
    expect(screen.getByText('7글자를 넣어 주세요')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'z' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(onAction).toHaveBeenCalledWith({ type: 'guess', slot: 0, word: 'BARTHEZ' })
  })

  test('한글 입력 상태(e.key가 자모)여도 물리 키(e.code)로 영문 입력', () => {
    render(<Game {...props({ onAction: vi.fn() })} />)
    fireEvent.click(shirtBtn(16))
    const rows = screen.getAllByRole('group', { name: /^시도 / })
    const ko: Record<string, string> = { B: 'ㅠ', A: 'ㅁ', R: 'ㄱ', T: 'ㅅ', H: 'ㅗ', E: 'ㄷ', Z: 'ㅋ' }
    for (const ch of 'BARTHEZ') fireEvent.keyDown(window, { key: ko[ch], code: `Key${ch}` })
    expect(rows[0]).toHaveTextContent('BARTHEZ')
  })

  test('옆 키를 빠르게 이어 누를 때 조합 중 중복 keydown은 한 번만 들어간다', () => {
    render(<Game {...props({ onAction: vi.fn() })} />)
    fireEvent.click(shirtBtn(16))
    const rows = screen.getAllByRole('group', { name: /^시도 / })
    const ime = { key: 'Process', keyCode: 229 }
    // B를 누른 채 A를 누르면 입력기가 B keydown을 조합 중으로 한 번 더 보낸다
    fireEvent.keyDown(window, { ...ime, code: 'KeyB' })
    fireEvent.keyDown(window, { ...ime, code: 'KeyA' })
    fireEvent.keyDown(window, { ...ime, code: 'KeyB', isComposing: true })
    fireEvent.keyUp(window, { ...ime, code: 'KeyB' })
    fireEvent.keyUp(window, { ...ime, code: 'KeyA' })
    expect(rows[0]).toHaveTextContent(/^BA$/)
    // 같은 글자를 떼었다 다시 누르면 두 번 들어간다
    fireEvent.keyDown(window, { ...ime, code: 'KeyR' })
    fireEvent.keyUp(window, { ...ime, code: 'KeyR' })
    fireEvent.keyDown(window, { ...ime, code: 'KeyR', isComposing: true })
    fireEvent.keyUp(window, { ...ime, code: 'KeyR' })
    expect(rows[0]).toHaveTextContent(/^BARR$/)
  })

  test('렌더 전에 이어 온 keydown도 누른 순서대로 한 글자씩 들어간다', () => {
    render(<Game {...props({ onAction: vi.fn() })} />)
    fireEvent.click(shirtBtn(16))
    const rows = screen.getAllByRole('group', { name: /^시도 / })
    act(() => {
      for (const ch of 'barthez') window.dispatchEvent(new KeyboardEvent('keydown', { key: ch }))
    })
    expect(rows[0]).toHaveTextContent(/^BARTHEZ$/)
  })

  test('화면 키보드: 글자별 최고 색, 누르면 입력', () => {
    const onAction = vi.fn()
    const s = run({ type: 'guess', slot: 7, word: 'PIETT' })
    render(<Game {...props({ onAction, publicState: logic.publicState(s) })} />)
    fireEvent.click(shirtBtn(17))
    const kb = screen.getByRole('group', { name: '자판' })
    expect(within(kb).getByRole('button', { name: 'P' })).toHaveAttribute('data-color', 'g')
    expect(within(kb).getByRole('button', { name: 'I' })).toHaveAttribute('data-color', 'y')
    expect(within(kb).getByRole('button', { name: 'Q' })).not.toHaveAttribute('data-color')
    for (const ch of 'PETIT') fireEvent.click(within(kb).getByRole('button', { name: ch }))
    fireEvent.click(within(kb).getByRole('button', { name: '입력' }))
    expect(onAction).toHaveBeenCalledWith({ type: 'guess', slot: 7, word: 'PETIT' })
  })

  test('화면 키보드 아랫줄: 왼쪽 Delete, 오른쪽 Enter', () => {
    render(<Game {...props({ onAction: vi.fn() })} />)
    fireEvent.click(shirtBtn(16))
    const rows = within(screen.getByRole('group', { name: '자판' })).getAllByRole('button')
    expect(rows.map((b) => b.textContent).slice(19)).toEqual(['Delete', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Enter'])
  })

  test('기호가 있는 이름은 기호를 칸에 고정하고 글자만 입력', () => {
    const onAction = vi.fn()
    render(<Game {...props({ onAction })} />)
    fireEvent.click(shirtBtn(20))
    const row = screen.getAllByRole('group', { name: /^시도 / })[0]
    expect(row.querySelectorAll('.m11-box')).toHaveLength(10)
    expect(row).toHaveTextContent("'")
    for (const ch of 'DTREZEGUET') fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(onAction).toHaveBeenCalledWith({ type: 'guess', slot: 10, word: 'DTREZEGUET' })
  })

  test('힌트 버튼은 -0.5점, 누르면 hint, 연 힌트는 보인다', () => {
    const onAction = vi.fn()
    const { rerender } = render(<Game {...props({ onAction })} />)
    fireEvent.click(shirtBtn(16))
    const btn = screen.getByRole('button', { name: /힌트/ })
    expect(btn).toHaveTextContent('-0.5점')
    fireEvent.click(btn)
    expect(onAction).toHaveBeenCalledWith({ type: 'hint', slot: 0 })
    rerender(<Game {...props({ onAction, publicState: logic.publicState(run({ type: 'hint', slot: 0 })) })} />)
    expect(screen.getByRole('button', { name: /힌트/ })).toBeDisabled()
    expect(screen.getByText('국적')).toBeInTheDocument()
    expect(screen.getAllByText('프랑스').length).toBeGreaterThan(0)
  })

  test('맞힌 칸 워들은 입력이 막힌다', () => {
    const onAction = vi.fn()
    const s = run({ type: 'guess', slot: 9, word: 'HENRY' })
    render(<Game {...props({ onAction, publicState: logic.publicState(s) })} />)
    expect(within(shirtBtn(12)).getByText('HENRY')).toBeInTheDocument()
    expect(screen.getByText('1/11')).toBeInTheDocument()
    fireEvent.click(shirtBtn(12))
    expect(screen.queryByRole('group', { name: '자판' })).toBeNull()
    expect(screen.queryByRole('button', { name: /힌트/ })).toBeNull()
    for (const ch of 'abcde') fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(onAction).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /경기장/ }))
    expect(screen.getByRole('list', { name: '선발 11명' })).toBeInTheDocument()
  })

  test('보던 칸을 맞히면 잠깐 뒤 경기장으로 돌아간다', () => {
    vi.useFakeTimers()
    try {
      const { rerender } = render(<Game {...props()} />)
      fireEvent.click(shirtBtn(12))
      rerender(<Game {...props({ publicState: logic.publicState(run({ type: 'guess', slot: 9, word: 'HENRY' })) })} />)
      expect(screen.getByText('맞혔습니다')).toBeInTheDocument()
      act(() => { vi.advanceTimersByTime(1000) })
      expect(screen.getByRole('list', { name: '선발 11명' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  test('서버 오류는 그 칸에서만 보이고 다른 칸으로 옮기면 숨긴다', () => {
    const { rerender } = render(<Game {...props()} />)
    fireEvent.click(shirtBtn(16))
    rerender(<Game {...props({ error: '이미 힌트를 열었습니다' })} />)
    expect(screen.getByRole('alert')).toHaveTextContent('이미 힌트를 열었습니다')
    fireEvent.click(screen.getByRole('button', { name: /경기장/ }))
    fireEvent.click(shirtBtn(15))
    expect(screen.queryByText('이미 힌트를 열었습니다')).toBeNull()
  })

  test('포기는 두 번 눌러야 한다', () => {
    const onAction = vi.fn()
    render(<Game {...props({ onAction })} />)
    fireEvent.click(screen.getByRole('button', { name: '포기' }))
    expect(onAction).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '한 번 더 누르면 포기' }))
    expect(onAction).toHaveBeenCalledWith({ type: 'give_up' })
  })

  test('끝나면 11명 이름 목록과 점수', () => {
    const s = run({ type: 'guess', slot: 9, word: 'HENRY' }, { type: 'give_up' })
    render(<Game {...props({ publicState: logic.publicState(s), finished: true, score: 0.91, reveal: logic.reveal(P) })} />)
    const list = screen.getByRole('list', { name: '정답 11명' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(11)
    expect(within(list).getByText('파비앵 바르테즈')).toBeInTheDocument()
    expect(within(list).getByText('BARTHEZ')).toBeInTheDocument()
    expect(screen.getByText('0.91점')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '포기' })).toBeNull()
  })
})
