import { describe, expect, it } from 'vitest'
import {
  RAINBOW_SEASONS,
  SEASON_ANCHOR_MS,
  WEATHERS,
  WEATHER_NEXT,
  WEATHER_PULL,
  WEATHER_SECONDS,
  WEATHER_SHARE,
  conditionsAt,
  forecast,
  formatClock,
  inHours,
  isNight,
  isSnow,
  isWet,
  nextTideChange,
  nightLevel,
  seasonAt,
  tideAt,
  weatherAt,
  weatherDay,
  weatherIs,
  weatherSpanAt,
  type Weather,
} from './clock.ts'

const at = (y: number, mo: number, d: number, h: number, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h - 9, mi, s) // KST 시각 → ms

describe('clock', () => {
  it('KST 자정은 게임 0시, 실제 1초 = 게임 1분, 24분마다 다시 0시', () => {
    expect(conditionsAt(at(2026, 11, 23, 0)).gameMinute).toBe(0)
    expect(conditionsAt(at(2026, 11, 23, 0, 0, 59)).gameMinute).toBe(59)
    expect(conditionsAt(at(2026, 11, 23, 0, 23, 59)).gameMinute).toBe(1439)
    expect(conditionsAt(at(2026, 11, 23, 0, 24)).gameMinute).toBe(0)
    expect(conditionsAt(at(2026, 11, 23, 0, 24)).gameDay).toBe(conditionsAt(at(2026, 11, 23, 0)).gameDay + 1)
  })

  it('계절: 기준 주는 봄, 1주마다 다음 계절, 4주 뒤 다시 봄, 기준 1ms 전은 겨울', () => {
    expect(conditionsAt(SEASON_ANCHOR_MS).season).toBe('spring')
    expect(conditionsAt(at(2026, 11, 29, 23, 59, 59)).season).toBe('spring')
    expect(conditionsAt(at(2026, 11, 30, 0)).season).toBe('summer')
    expect(conditionsAt(at(2026, 12, 7, 0)).season).toBe('autumn')
    expect(conditionsAt(at(2026, 12, 14, 0)).season).toBe('winter')
    expect(conditionsAt(at(2026, 12, 21, 0)).season).toBe('spring')
    expect(conditionsAt(SEASON_ANCHOR_MS - 1).season).toBe('winter')
  })

  const DAY = 86_400_000
  const KST = 9 * 3_600_000
  const firstDay = Math.floor((SEASON_ANCHOR_MS + KST) / DAY)

  it('날씨 사슬: 하루 구간이 KST 0시부터 24시까지 빈틈없이 이어지고, 길이는 표 범위 안(0시에 잘린 마지막 구간만 짧다)', () => {
    for (let d = firstDay - 3; d < firstDay + 60; d++) {
      const spans = weatherDay(d)
      expect(spans[0].from).toBe(d * DAY - KST)
      expect(spans.at(-1)!.to).toBe((d + 1) * DAY - KST)
      spans.forEach((sp, i) => {
        if (i > 0) expect(sp.from).toBe(spans[i - 1].to)
        const [lo, hi] = WEATHER_SECONDS[sp.weather]
        const sec = (sp.to - sp.from) / 1000
        expect(Number.isInteger(sec)).toBe(true)
        expect(sec).toBeLessThanOrEqual(hi)
        if (i < spans.length - 1) expect(sec).toBeGreaterThanOrEqual(lo)
      })
    }
  })

  it('날씨 사슬: 이웃으로만 넘어가고, 바로 전 날씨로 곧장 돌아가지 않으며(남는 이웃이 없을 때만), 무지개는 봄·여름 비 뒤 맑음·흐림 앞에만', () => {
    for (let d = firstDay; d < firstDay + 56; d++) {
      const season = seasonAt(d * DAY - KST)
      const seq = weatherDay(d).map((x) => x.weather)
      const plain = seq.filter((w) => w !== 'rainbow')
      for (let i = 1; i < plain.length; i++) expect(WEATHER_NEXT[plain[i - 1]], `${plain[i - 1]}→${plain[i]}`).toContain(plain[i])
      for (let i = 2; i < plain.length; i++) {
        if (plain[i] !== plain[i - 2]) continue
        const near = WEATHER_NEXT[plain[i - 1]].filter((x) => (WEATHER_PULL[season][x] ?? 0) > 0)
        expect(near, `${season} ${plain[i - 2]}→${plain[i - 1]}→${plain[i]}`).toEqual([plain[i]])
      }
      seq.forEach((w, i) => {
        if (w !== 'rainbow') return
        expect(RAINBOW_SEASONS).toContain(season)
        if (i > 0) expect(isWet(seq[i - 1])).toBe(true)
        if (i < seq.length - 1) expect(['sun', 'cloudy']).toContain(seq[i + 1])
      })
    }
  })

  it('날씨 비율: 계절마다 400일(약 34,000구간) 돌린 시간 비율이 표(WEATHER_SHARE)와 ±3%p 안, 겨울만 눈·눈보라', () => {
    const days = (season: number) => Array.from({ length: 400 }, (_, k) => firstDay + 28 * Math.floor(k / 7) + 7 * season + (k % 7))
    ;(['spring', 'summer', 'autumn', 'winter'] as const).forEach((season, si) => {
      const tot: Partial<Record<Weather, number>> = {}
      let sum = 0
      for (const d of days(si)) {
        expect(seasonAt(d * DAY - KST)).toBe(season)
        for (const sp of weatherDay(d)) {
          tot[sp.weather] = (tot[sp.weather] ?? 0) + (sp.to - sp.from)
          sum += sp.to - sp.from
        }
      }
      const pct = (w: Weather) => (100 * (tot[w] ?? 0)) / sum
      for (const w of WEATHERS) {
        if (w === 'rainbow') continue
        const want = WEATHER_SHARE[season][w] ?? 0
        const got = pct(w) + (w === 'sun' ? pct('rainbow') : 0)
        expect(Math.abs(got - want), `${season} ${w} ${got.toFixed(1)}%`).toBeLessThanOrEqual(3)
      }
      const snowy = (['snow', 'blizzard'] as const).some((w) => (tot[w] ?? 0) > 0)
      expect(snowy).toBe(season === 'winter')
      if (season === 'winter') for (const w of ['drizzle', 'rain', 'downpour', 'thunder', 'rainbow'] as const) expect(tot[w] ?? 0, w).toBe(0)
      // 무지개는 봄·여름 시간의 1~5%
      if (RAINBOW_SEASONS.includes(season)) {
        expect(pct('rainbow')).toBeGreaterThan(1)
        expect(pct('rainbow')).toBeLessThan(5)
      } else expect(tot.rainbow ?? 0).toBe(0)
    })
  })

  it('날씨는 시각만의 함수: conditionsAt·weatherAt·weatherSpanAt이 같은 값, 구간 경계 1ms 전후', () => {
    for (const sp of weatherDay(firstDay + 30).slice(0, 20)) {
      expect(weatherAt(sp.from)).toBe(sp.weather)
      expect(weatherAt(sp.to - 1)).toBe(sp.weather)
      expect(conditionsAt(sp.from + 1234).weather).toBe(sp.weather)
      expect(weatherSpanAt(sp.from + 1)).toEqual(sp)
    }
  })

  it('날씨 골든 값: 해시·표가 바뀌면 지난 시각의 날씨(던질 때 조건)가 달라지므로 고정한다', () => {
    const golden: [number, Weather][] = [
      [at(2026, 11, 23, 0), 'fog'],
      [at(2026, 11, 30, 12, 34), 'cloudy'],
      [at(2026, 12, 9, 7, 5), 'sun'],
      [at(2026, 12, 19, 6, 30), 'blizzard'],
      [at(2027, 1, 2, 23, 59), 'rain'],
      [at(2027, 3, 15, 15, 0), 'drizzle'],
    ]
    for (const [t, w] of golden) expect(weatherAt(t), new Date(t).toISOString()).toBe(w)
  })

  it('일기예보: 지금 구간부터 끝 시각까지 빈틈없이, KST 0시를 넘어도 이어지고 같은 날씨는 합친다', () => {
    const now = at(2026, 12, 25, 22, 17)
    const list = forecast(now, now + 4 * 3_600_000)
    expect(list[0].from).toBeLessThanOrEqual(now)
    expect(list[0].weather).toBe(weatherAt(now))
    for (let i = 1; i < list.length; i++) {
      expect(list[i].from).toBe(list[i - 1].to)
      expect(list[i].weather).not.toBe(list[i - 1].weather)
    }
    expect(list.at(-1)!.to).toBeGreaterThanOrEqual(now + 4 * 3_600_000)
    expect(list.some((x) => x.from <= at(2026, 12, 26, 0) && x.to > at(2026, 12, 26, 0))).toBe(true)
  })

  it('weatherIs: 날씨 하나는 그대로, 묶음은 맑은 날·비·눈·궂은 날', () => {
    expect(weatherIs('rain', 'rain')).toBe(true)
    expect(weatherIs('drizzle', 'rain')).toBe(false)
    expect(WEATHERS.filter((w) => weatherIs(w, 'clear'))).toEqual(['sun', 'rainbow', 'cloudy', 'fog'])
    expect(WEATHERS.filter((w) => weatherIs(w, 'wet'))).toEqual(['drizzle', 'rain', 'downpour', 'thunder', 'snow', 'blizzard'])
    expect(WEATHERS.filter((w) => weatherIs(w, 'storm'))).toEqual(['downpour', 'thunder', 'blizzard'])
  })

  it('isSnow: 눈·눈보라, 그리고 옛 세이브의 겨울 비만 눈', () => {
    const c = { gameMinute: 0, gameDay: 0 }
    expect(isSnow({ ...c, season: 'winter', weather: 'snow' })).toBe(true)
    expect(isSnow({ ...c, season: 'winter', weather: 'blizzard' })).toBe(true)
    expect(isSnow({ ...c, season: 'winter', weather: 'rain' })).toBe(true)
    expect(isSnow({ ...c, season: 'winter', weather: 'sun' })).toBe(false)
    for (const season of ['spring', 'summer', 'autumn'] as const) {
      expect(isSnow({ ...c, season, weather: 'rain' }), season).toBe(false)
    }
  })

  it('inHours: 일반 구간과 자정을 넘는 구간, 경계', () => {
    expect(inHours(6 * 60, [6, 19])).toBe(true)
    expect(inHours(19 * 60, [6, 19])).toBe(false)
    expect(inHours(23 * 60, [18, 2])).toBe(true)
    expect(inHours(1 * 60 + 59, [18, 2])).toBe(true)
    expect(inHours(2 * 60, [18, 2])).toBe(false)
    expect(inHours(12 * 60, [18, 2])).toBe(false)
  })

  it('isNight: 20:00~4:59 밤, 19:59·5:00 낮', () => {
    expect(isNight(20 * 60)).toBe(true)
    expect(isNight(19 * 60 + 59)).toBe(false)
    expect(isNight(4 * 60 + 59)).toBe(true)
    expect(isNight(5 * 60)).toBe(false)
  })

  it('nightLevel: 정오 0, 자정 1, 19:00은 0과 1 사이, 5:30은 0과 1 사이, 6:00 이후 0', () => {
    expect(nightLevel(12 * 60)).toBe(0)
    expect(nightLevel(0)).toBe(1)
    expect(nightLevel(19 * 60)).toBeGreaterThan(0)
    expect(nightLevel(19 * 60)).toBeLessThan(1)
    expect(nightLevel(5 * 60 + 30)).toBeGreaterThan(0)
    expect(nightLevel(5 * 60 + 30)).toBeLessThan(1)
    expect(nightLevel(6 * 60)).toBe(0)
    expect(nightLevel(15 * 60)).toBe(0)
    expect(nightLevel(20 * 60)).toBe(1)
  })

  it("formatClock: 0 → '00:00', 14*60+37 → '14:30', 1439 → '23:50'", () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(14 * 60 + 37)).toBe('14:30')
    expect(formatClock(1439)).toBe('23:50')
    expect(formatClock(9 * 60 + 5)).toBe('09:00')
  })

  it('tideAt: 썰물 2~6시·14~18시, 음수·1440 이상도 mod', () => {
    expect(tideAt(1 * 60 + 59)).toBe('high')
    expect(tideAt(2 * 60)).toBe('low')
    expect(tideAt(5 * 60 + 59)).toBe('low')
    expect(tideAt(6 * 60)).toBe('high')
    expect(tideAt(14 * 60)).toBe('low')
    expect(tideAt(17 * 60 + 59)).toBe('low')
    expect(tideAt(18 * 60)).toBe('high')
    expect(tideAt(-1)).toBe('high')
    expect(tideAt(1440 + 120)).toBe('low')
    expect(tideAt(-1440 + 15 * 60)).toBe('low')
  })

  it('nextTideChange: 다음 바뀌는 게임 분(0~1439)', () => {
    expect(nextTideChange(0)).toBe(120)
    expect(nextTideChange(120)).toBe(360)
    expect(nextTideChange(130)).toBe(360)
    expect(nextTideChange(359)).toBe(360)
    expect(nextTideChange(360)).toBe(840)
    expect(nextTideChange(1000)).toBe(1080)
    expect(nextTideChange(1100)).toBe(120)
    expect(nextTideChange(-1)).toBe(120)
    expect(nextTideChange(1440 + 130)).toBe(360)
  })
})
