// 일기예보 문구(화면 전용, 순수 함수). 날씨는 시각만의 함수라 앞날을 그대로 계산한다(clock.ts forecast)
import { forecast, KST_OFFSET_MS, WEATHER_NAMES, type WeatherSpan } from './clock.ts'

/** 예보 창이 보여 주는 앞날(실제 3시간) */
export const FORECAST_MS = 3 * 3_600_000

/** 구간이 끝날 때까지 남은 분(최소 1). 지금 시각과 끝 시각을 각각 분으로 반올림해 빼서, 다음 줄 시각(realClock)과 늘 맞는다 */
export function minutesLeft(span: WeatherSpan, nowMs: number): number {
  return Math.max(1, Math.round(span.to / 60_000) - Math.round(nowMs / 60_000))
}

/** 구간 길이(분, 최소 1). 시작·끝을 각각 분으로 반올림해 빼서 줄마다 보이는 시각(realClock)과 맞는다 */
export function spanMinutes(span: WeatherSpan): number {
  return Math.max(1, Math.round(span.to / 60_000) - Math.round(span.from / 60_000))
}

/** 실제 시각(KST) 'HH:MM', 분은 반올림 */
export function realClock(ms: number): string {
  const d = new Date(Math.round(ms / 60_000) * 60_000 + KST_OFFSET_MS)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** 한 줄 예보: "비 12분 남음 → 폭우 → 뇌우" (다음 날씨 next개) */
export function forecastLine(nowMs: number, next = 2): string {
  const spans = forecast(nowMs, nowMs + FORECAST_MS)
  const [cur, ...rest] = spans
  return [`${WEATHER_NAMES[cur.weather]} ${minutesLeft(cur, nowMs)}분 남음`, ...rest.slice(0, next).map((s) => WEATHER_NAMES[s.weather])].join(' → ')
}
