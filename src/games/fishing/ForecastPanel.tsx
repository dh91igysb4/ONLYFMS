// 일기예보 창(마을회관 1층 게시판·HUD 시계): 지금 날씨와 남은 시간, 앞으로 3시간 날씨. 날씨는 시각만의 함수라 화면이 계산한다
import { useEffect, useState } from 'react'
import { forecast, WEATHER_NAMES } from './clock.ts'
import { FORECAST_MS, minutesLeft, realClock, spanMinutes } from './forecast.ts'
import { spriteDataUrl } from './sprites.ts'

const TICK_MS = 5_000

export function ForecastPanel({ now }: { now: () => number }) {
  const [t, setT] = useState(now)
  useEffect(() => {
    const id = window.setInterval(() => setT(now()), TICK_MS)
    return () => window.clearInterval(id)
  }, [now])
  const [cur, ...rest] = forecast(t, t + FORECAST_MS)
  return (
    <section className="fish-panel-body fish-forecast" aria-label="일기예보">
      <p className="fish-forecast-now" data-testid="fish-forecast-now">
        <img src={spriteDataUrl(`icon-${cur.weather}`, 3)} alt="" />
        <span>
          지금 <strong>{WEATHER_NAMES[cur.weather]}</strong> · {minutesLeft(cur, t)}분 남음
        </span>
      </p>
      <ol className="fish-forecast-list" aria-label="앞으로 3시간">
        {rest.map((s) => (
          <li key={s.from}>
            <span className="fish-forecast-time">{realClock(s.from)}</span>
            <img src={spriteDataUrl(`icon-${s.weather}`, 2)} alt="" />
            <span>{WEATHER_NAMES[s.weather]}</span>
            <span className="muted">{spanMinutes(s)}분</span>
          </li>
        ))}
      </ol>
      <p className="muted">실제 시각 기준 앞으로 3시간 예보입니다. 날씨마다 나오는 물고기가 다릅니다.</p>
    </section>
  )
}
