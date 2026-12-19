import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import { formatClock, isNight, isSnow, SEASON_NAMES, WEATHER_NAMES, tideAt, type Conditions } from './clock.ts'
import { effectiveBarSize, surgePhase, type Bar, type BarParams } from './minigame.ts'
import { CoastBadge, HudIcon } from './HudArt.tsx'
import type { Phase } from './scene.ts'

type Sky = { cond: Conditions; tidal: boolean; snowy: boolean }
export type SkyDisplay = { update(cond: Conditions, tidal: boolean, snowy: boolean): void }

export function skyLabel({ cond, tidal, snowy }: Sky) {
  const dark = isNight(cond.gameMinute)
  const w = cond.weather
  const weather = w === 'sun' && dark ? 'night' : snowy && w === 'downpour' ? 'blizzard'
    : (snowy && w === 'drizzle') || (w === 'rain' && (snowy || isSnow(cond))) ? 'snow' : w
  const tide = tidal ? tideAt(cond.gameMinute) === 'low' ? '썰물' : '밀물' : ''
  const season = SEASON_NAMES[cond.season]
  const label = weather === 'night' ? '맑은 밤' : WEATHER_NAMES[weather]
  return { weather, season, label, tide, time:formatClock(cond.gameMinute) } as const
}

export function SkyClock({ display, initial }: { display: Ref<SkyDisplay>; initial: Sky }) {
  const [sky, change] = useState(initial)
  const prev = useRef(initial)
  useImperativeHandle(display, () => ({
    update(cond, tidal, snowy) {
      const last = prev.current
      if (last.cond.gameDay === cond.gameDay && Math.floor(last.cond.gameMinute / 10) === Math.floor(cond.gameMinute / 10)
        && last.snowy === snowy && last.tidal === tidal && last.cond.weather === cond.weather && last.cond.season === cond.season) return
      prev.current = { cond, tidal, snowy }
      change(prev.current)
    },
  }), [])
  const { season, label, time, tide, weather } = skyLabel(sky)
  return <span className="fv-clock">
    <span role="img" aria-label={label} title={label}><HudIcon name={weather} /></span>
    <span>{season}</span><time>{time}</time>{tide && <span className="fv-tide">{tide}</span>}
  </span>
}

export function SeaStatus({ place, gold, count, capacity, initial, display, onForecast }: {
  onForecast?: () => void; place: string; gold: string; count: number; capacity: number; initial: Sky; display: Ref<SkyDisplay>
}) {
  return <><div className="fv-location">
    <CoastBadge />
    <div><strong className="fish-place" title={place} aria-label={`지금 있는 곳 ${place}`}>{place}</strong>
      <button type="button" className="fv-forecast" aria-label="일기예보" title="일기예보" onClick={onForecast}>
        <SkyClock display={display} initial={initial} />
      </button>
    </div>
  </div>
  <div className="fv-wallet">
    <strong className="fish-gold"><HudIcon name="coin" />{gold}</strong>
    <span className="fv-space" data-full={count >= capacity} aria-label={`가방 ${capacity}칸 중 ${count}칸 사용`}>
      <HudIcon name="bag" />{count >= capacity ? '가방 가득' : `${count} / ${capacity}`}
    </span>
  </div></>
}

export type FishingDisplay = { update(gauge: number, bar: Bar | null, params: BarParams | null): void }

export function trackValues(bar: Bar, params: BarParams) {
  const height = effectiveBarSize(params, bar.t)
  const bottom = Math.max(0, Math.min(1 - height, bar.barPos - height / 2))
  return { height, bottom, fish:bar.fishPos, progress:bar.progress, surge:params.behavior === 'surge' && surgePhase(bar.t) === 'surge' }
}

// Only the changing marks move each frame. The simulation owns timing,
// overlap, bar size (including mythic surges) and the win condition.
export function FishingMeter({ phase, display }: { phase: Phase; display: Ref<FishingDisplay> }) {
  const meter = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLOutputElement>(null)
  useImperativeHandle(display, () => ({
    update(gauge, bar, params) {
      const node = meter.current
      if (!node) return
      const put = (key: string, value: number) => node.style.setProperty(key, (100 * value).toFixed(2) + '%')
      if (phase === 'charging') put('--power', gauge)
      if (phase !== 'fighting' || !bar || !params) return
      const v = trackValues(bar, params)
      put('--bar', v.bottom)
      put('--size', v.height)
      put('--fish', v.fish)
      put('--progress', v.progress)
      const percent = Math.floor(v.progress * 100) + '%'
      if (label.current && label.current.textContent !== percent) label.current.textContent = percent
      node.classList.toggle('fv-surge', v.surge)
    },
  }), [phase])
  if (phase === 'charging') return <div ref={meter} className="fv-power" role="img" aria-label="던지는 힘"><i /></div>
  if (phase !== 'fighting') return null
  return <div className="fv-fight" ref={meter} role="img" aria-label="물고기를 초록 막대 안에 유지하세요">
    <output ref={label} aria-live="off" />
    <div className="fv-current"><div className="fv-target"/><HudIcon name="fish" /></div>
    <div className="fv-progress"><i /></div>
    <b>용솟음</b>
  </div>
}
