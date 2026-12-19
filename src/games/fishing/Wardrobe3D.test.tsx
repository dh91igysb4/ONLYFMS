import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { fittingView, type Look } from '../../../valley-blockout/live-fitting.mjs'
import { encodeFace, preset } from '../../../valley-blockout/portrait-settings.mjs'
import { DEFAULT_AREAS } from './data.ts'
import type { View } from './logic.ts'
import { WardrobePanel } from './WardrobePanel.tsx'

// WebGL만 대체하고 실제 미리보기의 마운트, 갱신, 해제를 거친다.
vi.mock('../../../valley-blockout/live-fitting.mjs', () => ({ fittingView: vi.fn() }))
const draw = vi.fn<(look: Look) => void>()
const dispose = vi.fn()
beforeEach(() => {
  draw.mockClear()
  dispose.mockClear()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.mocked(fittingView).mockReturnValue({ draw, dispose })
})
afterEach(() => {
  vi.restoreAllMocks()
})

const worn = { hat: 'captain', top: 'marine', bottom: 'cargo', hair: 'bob', hairColor: 'ash', rodSkin: 'silver' }
const saved = encodeFace({ ...preset('E'), eyeTilt: -2 })
async function setup() {
  const view: View = {
    gold: 10_000, totalEarned: 0, rodTier: 1, bagTier: 1, areas: [...DEFAULT_AREAS],
    bag: [], dex: {}, legends: [], tackles: [], equipped: [], challenges: {}, pending: null,
    wardrobe: Object.entries(worn).map(([slot, id]) => `${slot}:${id}`), outfit: { ...worn }, faceCode: saved,
  }
  const onFace = vi.fn<(code: string) => Promise<boolean>>().mockResolvedValue(true)
  const props = { view, onFace, onWear: vi.fn(), onBuy: vi.fn(), busy: false, canBuy: true }
  const { rerender } = render(<WardrobePanel {...props} />)
  await shows({ outfit: worn, faceCode: saved, close: true, rod: false, angle: 0 })
  return { ...props, update: (next: Partial<View>) => rerender(<WardrobePanel {...props} view={{ ...view, ...next }} />) }
}
const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const shows = (look: Partial<Look>) =>
  waitFor(() => expect(draw).toHaveBeenLastCalledWith(expect.objectContaining(look)))
function load(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '얼굴 링크 또는 코드' }), { target: { value: text } })
  click('불러오기')
}

describe('3D 옷장과 얼굴 편집', () => {
  test('입혀 보기와 회전은 해당 부위의 미리보기만 바꾸고 부위를 옮기면 실제 착장으로 돌아간다', async () => {
    const { onFace, onWear, onBuy } = await setup()
    click('밀짚모자 입혀 보기')
    click('돌려 보기')
    await shows({ outfit: { ...worn, hat: 'straw' }, faceCode: saved, angle: 90 })
    fireEvent.click(screen.getByRole('tab', { name: '낚싯대' }))
    await shows({ outfit: worn, faceCode: saved, close: false, rod: true })
    click('벚꽃 입혀 보기')
    await shows({ outfit: { ...worn, rodSkin: 'pink' }, faceCode: saved })
    expect(onWear).not.toHaveBeenCalled()
    expect(onBuy).not.toHaveBeenCalled()
    expect(onFace).not.toHaveBeenCalled()
  })

  test('착용한 모자로 편집을 시작하고 임시 모자 숨김과 얼굴 변경은 취소하면 사라진다', async () => {
    const { onFace, onWear } = await setup()
    click('밀짚모자 입혀 보기')
    await shows({ outfit: { ...worn, hat: 'straw' } })
    click('얼굴 편집')
    await shows({ outfit: worn, faceCode: saved })
    click('모자 숨기기')
    click('D형')
    await shows({ outfit: { ...worn, hat: 'none' }, faceCode: encodeFace(preset('D')) })
    click('취소')
    await shows({ outfit: worn, faceCode: saved })
    expect(screen.queryByText('입혀 보는 중')).not.toBeInTheDocument()
    expect(onWear).not.toHaveBeenCalled()
    expect(onFace).not.toHaveBeenCalled()
  })

  test('편집기 링크에서 얼굴을 불러와 개별 특징을 바꾼 뒤 저장해도 옷장의 머리와 옷은 유지된다', async () => {
    const { update, onFace, onWear, onBuy } = await setup()
    click('얼굴 편집')
    fireEvent.click(screen.getByText('기존 얼굴 불러오기'))
    const imported = { ...preset('C'), smile: 2 }
    load(`https://example.org/face.html?face=${encodeFace(imported)}&gear=1`)
    await shows({ faceCode: encodeFace(imported), outfit: worn })
    click('눈')
    click('깊은 눈')
    fireEvent.change(screen.getByRole('slider', { name: /눈 간격/ }), { target: { value: '-3' } })
    click('꾸미기')
    click('둥근 안경')
    const next = encodeFace({ ...imported, eyes: 'D', eyeGap: -3, glasses: true })
    await shows({ faceCode: next, outfit: worn })
    click('얼굴 저장')
    expect(onFace).toHaveBeenCalledWith(next)
    update({ faceCode: next })
    await screen.findByRole('region', { name: '옷장' })
    await shows({ outfit: worn, faceCode: next })
    expect(onWear).not.toHaveBeenCalled()
    expect(onBuy).not.toHaveBeenCalled()
  })

  test('잘못된 입력은 초안을 지우지 않고 유효한 코드를 불러온 뒤에도 원래 얼굴로 되돌릴 수 있다', async () => {
    const { onFace } = await setup()
    click('얼굴 편집')
    click('F형')
    fireEvent.click(screen.getByText('기존 얼굴 불러오기'))
    load('https://example.org/?face=bad')
    expect(screen.getByRole('alert')).toHaveTextContent(/코드를 확인/)
    await shows({ faceCode: encodeFace(preset('F')) })
    const code = encodeFace(preset('D'))
    load(code)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await shows({ faceCode: code })
    click('되돌리기')
    await shows({ faceCode: saved })
    expect(onFace).not.toHaveBeenCalled()
  })

  test.each(['거부', '통신 오류'])('저장 %s 시 초안을 유지하고 같은 얼굴로 다시 시도한다', async (failure) => {
    const { onFace } = await setup()
    if (failure === '거부') onFace.mockResolvedValueOnce(false)
    else onFace.mockRejectedValueOnce(new Error('offline'))
    click('얼굴 편집')
    click('C형')
    click('얼굴 저장')
    expect(button('저장 중…')).toBeDisabled()
    expect(button('취소')).toBeDisabled()
    expect(await screen.findByRole('alert')).toHaveTextContent(/저장하지 못했어요/)
    const draft = encodeFace(preset('C'))
    await shows({ faceCode: draft })
    click('얼굴 저장')
    await screen.findByRole('region', { name: '옷장' })
    expect(onFace.mock.calls).toEqual([[draft], [draft]])
  })

  test('렌더링을 잃으면 기존 옷장 그림으로 돌아가고 3D 미리보기 자원을 해제한다', async () => {
    await setup()
    const canvas = screen.getByRole('img', { name: '옷차림 3D 미리보기' })
    fireEvent(canvas, new Event('webglcontextlost'))
    expect(screen.getByRole('img', { name: '캐릭터 미리보기 (앞)' })).toBeInTheDocument()
    expect(dispose).toHaveBeenCalledTimes(1)
  })
})
