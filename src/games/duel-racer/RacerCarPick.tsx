import { GraphicsPicker, useGraphics } from './GraphicsPicker.tsx'
// 멀티 방 차 고르기 단계(차 고르기 설계 docs/superpowers/specs/2026-12-08-multi-car-select-design.md).
// 방 화면이 고르기 단계에서 띄운다. 성능 막대는 연습 메뉴와 같은 CarPicker를 쓴다.
import { useEffect, useRef } from 'react'
import type { MultiPickProps } from '../ui.ts'
import { CAR_IDS, CARS, type CarId } from './constants.ts'
import { loadCar, saveCar } from './prefs.ts'
import { CarPicker } from './RacerGame.tsx'

const isCar = (v: unknown): v is CarId => typeof v === 'string' && (CAR_IDS as readonly string[]).includes(v)
const FIELDSET = { border: 0, padding: 0, margin: 0, minWidth: 0 }

export function RacerCarPick({ options, value, locked, onPick }: MultiPickProps) {
  const graphics = useGraphics()
  const fixed = isCar(options.car) ? options.car : null
  const shown: CarId = fixed ?? (isCar(value) ? value : loadCar())
  // 아직 안 골랐으면 지난번 차를 한 번 골라 둔다(서버에 보내 다른 사람에게도 보인다)
  const sent = useRef(false)
  useEffect(() => {
    if (fixed || locked || value !== null || sent.current) return
    sent.current = true
    onPick(loadCar())
  }, [fixed, locked, value, onPick])
  return (
    <div className="dr dr-pick" data-testid="racer-car-pick">
      <GraphicsPicker {...graphics} />
      {fixed && <p className="page-note">이 방은 {CARS[fixed].name} 고정입니다</p>}
      <fieldset disabled={locked || !!fixed} style={FIELDSET}>
        <CarPicker value={shown} onChange={(id) => { saveCar(id); onPick(id) }} credit />
      </fieldset>
    </div>
  )
}
