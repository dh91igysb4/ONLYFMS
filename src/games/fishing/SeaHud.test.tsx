import { act, cleanup, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, expect, test } from 'vitest'
import { SPECIES } from './data.ts'
import { FishIcon } from './FishIcon.tsx'
import { FishingMeter, SeaStatus, skyLabel, trackValues, type FishingDisplay, type SkyDisplay } from './SeaHud.tsx'
import { initBar, SURGE_CALM_MS, SURGE_PERIOD_MS, type BarParams } from './minigame.ts'

afterEach(cleanup)

const cond = { gameMinute: 359, gameDay: 1, season: 'spring' as const, weather: 'sun' as const }
const params: BarParams = { behavior:'surge', barSize:.38, difficulty:1, drain:1, pull:0 }

test('서버 시각을 10분 단위로 표시하고 물때 경계와 눈·밤을 반영한다', () => {
  const display = createRef<SkyDisplay>()
  const initial = { cond, tidal: true, snowy: false }
  render(<SeaStatus display={display} initial={initial} count={20} capacity={20} place="갯벌" gold="1 JWD" />)
  expect(screen.getByText('가방 가득')).toBeInTheDocument()
  expect(screen.getByText('05:50')).toBeInTheDocument()
  expect(screen.getByText('썰물')).toBeInTheDocument()
  act(() => display.current!.update({ ...cond, gameMinute: 360 }, true, false))
  expect(screen.getByText('밀물')).toBeInTheDocument()
  act(() => display.current!.update({ ...cond, gameMinute: 360, weather: 'rain' }, false, true))
  expect(screen.queryByText('밀물')).toBeNull()
  expect(screen.getByLabelText('눈')).toBeInTheDocument()
  expect(skyLabel({ ...initial, cond:{ ...cond, gameMinute: 1200 } }).weather).toBe('night')
})

test('신화 용솟음과 종료 때 실제 판정 폭을 따르고 위아래가 벗어나지 않는다', () => {
  const bar = { ...initBar(), barPos: 1, t: SURGE_CALM_MS }
  expect(trackValues(bar, params)).toMatchObject({ height:.21, bottom:.79, surge:true })
  expect(trackValues({ ...bar, barPos:0, t:SURGE_PERIOD_MS }, params)).toMatchObject({ height:.38, bottom:0, surge:false })
})

test('힘과 물고기 높이·진행률은 같은 프레임 값을 쓰고 낚시가 끝나면 사라진다', () => {
  const display = createRef<FishingDisplay>()
  const r = render(<FishingMeter display={display} phase="charging" />)
  act(() => display.current!.update(.51, null, null))
  expect(r.container.querySelector('.fv-power')).toHaveStyle({'--power':'51.00%'})
  r.rerender(<FishingMeter display={display} phase="fighting" />)
  act(() => display.current!.update(0, { ...initBar(), fishPos:.67, progress:.84, t:SURGE_CALM_MS }, params))
  expect(r.container.querySelector('.fv-surge')).toHaveStyle({'--fish':'67.00%', '--progress':'84.00%'})
  expect(screen.getByText('84%')).toBeInTheDocument()
  r.rerender(<FishingMeter display={display} phase="idle" />)
  expect(r.container).toBeEmptyDOMElement()
})

test('등록된 215종은 각각 다른 렌더링 칸을 사용한다', () => {
  const r = render(<>{SPECIES.map(s => <FishIcon key={s.id} id={s.id} models />)}</>)
  const tiles = [...r.container.querySelectorAll<HTMLElement>('.fv-catch')]
  const original = tiles.filter(t => !t.dataset.frontier)
  const frontier = tiles.filter(t => t.dataset.frontier)
  expect(tiles).toHaveLength(215)
  expect(new Set(original.map(t => t.style.backgroundPosition)).size).toBe(175)
  expect(new Set(frontier.map(t => t.style.backgroundPosition)).size).toBe(40)
})
