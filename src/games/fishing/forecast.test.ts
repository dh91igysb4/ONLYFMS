import { describe, expect, it } from 'vitest'
import { forecast, weatherSpanAt, WEATHER_NAMES } from './clock.ts'
import { FORECAST_MS, forecastLine, minutesLeft, realClock, spanMinutes } from './forecast.ts'

const T = Date.parse('2026-12-19T06:40:00+09:00')

describe('일기예보 문구(forecast.ts)', () => {
  it('realClock은 KST HH:MM이고 분은 반올림한다', () => {
    expect(realClock(Date.parse('2026-12-19T06:59:29+09:00'))).toBe('06:59')
    expect(realClock(Date.parse('2026-12-19T06:59:30+09:00'))).toBe('07:00')
    expect(realClock(Date.parse('2026-12-19T23:59:45+09:00'))).toBe('00:00')
  })

  it('남은 분은 다음 날씨가 시작하는 시각(realClock)과 맞는다: 지금 + 남은 분 = 다음 줄 시각', () => {
    for (let k = 0; k < 400; k++) {
      const now = T + k * 37_000
      const [cur, next] = forecast(now, now + FORECAST_MS)
      expect(next.from).toBe(cur.to)
      const left = minutesLeft(cur, now)
      expect(left).toBeGreaterThanOrEqual(1)
      if (cur.to - now >= 60_000) expect(realClock(Math.round(now / 60_000) * 60_000 + left * 60_000), String(now)).toBe(realClock(next.from))
    }
  })

  it('앞으로 3시간 목록은 끊김 없이 이어지고 같은 날씨가 둘 이어지지 않는다', () => {
    const spans = forecast(T, T + FORECAST_MS)
    expect(spans[0]).toEqual(weatherSpanAt(T))
    expect(spans.at(-1)!.to).toBeGreaterThanOrEqual(T + FORECAST_MS)
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i].from).toBe(spans[i - 1].to)
      expect(spans[i].weather).not.toBe(spans[i - 1].weather)
      expect(spanMinutes(spans[i])).toBeGreaterThanOrEqual(1)
      // 이 줄 시각 + 길이 = 다음 줄 시각
      if (i + 1 < spans.length) expect(realClock(Math.round(spans[i].from / 60_000) * 60_000 + spanMinutes(spans[i]) * 60_000)).toBe(realClock(spans[i + 1].from))
    }
  })

  it('한 줄 예보: "지금 날씨 N분 남음 → 다음 → 그다음"', () => {
    const [cur, a, b] = forecast(T, T + FORECAST_MS)
    expect(forecastLine(T)).toBe(`${WEATHER_NAMES[cur.weather]} ${minutesLeft(cur, T)}분 남음 → ${WEATHER_NAMES[a.weather]} → ${WEATHER_NAMES[b.weather]}`)
  })
})
