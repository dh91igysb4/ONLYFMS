import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { IsleShot, LiveRenderer } from '../../../valley-blockout/live-render.mjs'
import { IsleChoosePanel, WorkbenchPanel } from './IslePanels.tsx'
import { islandPlan } from './IslePreview.tsx'
import { ISLE_LAYOUTS } from './data.ts'
import { isleMap } from './isle.ts'
import { clearCost, ISLE_ZONES } from './isleEcon.ts'
import { logic, newIsle } from './logic.ts'
import { farmOn } from './research.ts'

const noop = () => {}
const island = {
  ...newIsle('twin'), house: 2, cleared: 5, housePos: { tx: 17, ty: 15 }, benchPos: { tx: 22, ty: 17 },
  deco: [{ id: 'bench' as const, tx: 23, ty: 17, rot: 1 as const }],
  tools: { axe: 2, pick: 2, shovel: 2 }, mats: { wood: 200, stone: 200, iron: 200, crystal: 0, goldOre: 0 },
}
const bench = { gold: 500000, busy: false, onCraft: noop, onBuild: noop, onMake: noop, onMakeDeco: noop }
function source() {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: noop, fillRect: noop,
  } as unknown as CanvasRenderingContext2D)
  const previewIsle = vi.fn((_opts: IsleShot) => document.createElement('canvas'))
  const preview = { renderer: { current: { previewIsle } as unknown as LiveRenderer }, projects: ['lighthouse'] }
  return { previewIsle, preview }
}
afterEach(() => vi.restoreAllMocks())

it('두 섬 8구역의 미리보기는 실제 개간 결과와 같고 저장값을 바꾸지 않는다', () => {
  for (const { id } of ISLE_LAYOUTS) {
    for (let zone = 1; zone <= ISLE_ZONES; zone++) {
      const isle = { ...newIsle(id), tools: island.tools, mats: island.mats, cleared: zone - 1 }
      const copy = structuredClone(isle)
      const plan = islandPlan(id, isle)
      expect(isle).toEqual(copy)
      const result = logic.apply({ ...logic.init(), isle }, { type: 'clear', zone, price: clearCost(zone).gold },
        { now: 12345678, rng: () => 0.5, gold: 1000000 })
      if ('error' in result) throw Error(result.error)
      const saved = result.state.isle!
      expect(plan.next).toBe(isleMap(id, saved.cleared, saved.house, saved.deco, farmOn()))
      expect(plan.cells.length).toBeGreaterThan(0)
    }
  }
})

it('섬을 내려다보기만 해서는 선택하지 않는다', async () => {
  const { preview, previewIsle } = source()
  const onChoose = vi.fn()
  render(<IsleChoosePanel preview={preview} busy={false} onChoose={onChoose} />)
  fireEvent.click(screen.getByRole('button', { name: '위에서 보기' }))
  await vi.waitFor(() => expect(previewIsle.mock.calls.filter(([shot]) => shot.top)).toHaveLength(2))
  expect(onChoose).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '쌍둥이 만 섬' }))
  expect(onChoose.mock.calls).toEqual([['twin']])
})

it('비교·확대 중에 집, 작업대, 회전 장식, 시설을 보존하고 개간 버튼만 원작 가격을 보낸다', async () => {
  const { preview, previewIsle } = source()
  const onClear = vi.fn()
  render(<WorkbenchPanel {...bench} isle={island} preview={preview} onClear={onClear} />)
  fireEvent.click(screen.getByRole('tab', { name: '개간' }))
  await vi.waitFor(() => expect(previewIsle).toHaveBeenCalledTimes(1))
  const after = previewIsle.mock.calls[0][0]
  expect(after.map).toBe(isleMap('twin', 6, 2, island.deco, farmOn(), { house: island.housePos, bench: island.benchPos }))
  expect(after.facilities).toEqual([expect.objectContaining({ id: 'lighthouse' })])
  fireEvent.click(screen.getByRole('button', { name: '현재' }))
  fireEvent.click(screen.getByRole('button', { name: '구역 확대' }))
  await vi.waitFor(() => expect(previewIsle.mock.calls.at(-1)?.[0]).toMatchObject({
    cleared: 5, zoom: true, cells: after.cells, deco: island.deco,
  }))
  expect(onClear).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '개간하기' }))
  expect(onClear.mock.calls).toEqual([[6, clearCost(6).gold]])
})

it('개간 완료 뒤에는 구역을 더 열 수 없고 표시할 칸이 없다', async () => {
  const { preview, previewIsle } = source()
  render(<WorkbenchPanel {...bench} isle={{ ...island, cleared: ISLE_ZONES }} preview={preview} onClear={noop} />)
  fireEvent.click(screen.getByRole('tab', { name: '개간' }))
  await vi.waitFor(() => expect(previewIsle.mock.calls[0]?.[0]).toMatchObject({ cells: [], cleared: ISLE_ZONES }))
  expect(screen.queryByRole('button', { name: '개간하기' })).toBeNull()
  expect(screen.getByText('섬을 모두 개간했습니다')).toBeTruthy()
})

it('렌더 실패 시 원래 지도로 돌아가고 도구·비용이 부족하면 개간할 수 없다', async () => {
  const { preview, previewIsle } = source()
  previewIsle.mockImplementation(() => { throw Error('context lost') })
  const { container } = render(<WorkbenchPanel {...bench} isle={{ ...newIsle('twin'), cleared: 6 }}
    gold={0} preview={preview} onClear={noop} />)
  fireEvent.click(screen.getByRole('tab', { name: '개간' }))
  await screen.findByText('노란색 땅이 이번에 열려요')
  expect(container.querySelector('canvas.fish-isle-thumb')).toBeTruthy()
  expect(screen.getByRole('button', { name: '개간하기' })).toBeDisabled()
})
