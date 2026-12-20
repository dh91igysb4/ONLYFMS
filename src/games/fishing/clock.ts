// 게임 시계: 실제 1초 = 게임 1분, 게임 하루 = 실제 24분. 브라우저와 Edge Function이 함께 쓰므로
// 순수 함수만 둔다 (Date.now·Math.random·DOM 없음, 시각은 인자로 받는다).

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
/**
 * 날씨(2026-12-19, logic v52): 게임 하루에 묶지 않고 실제 몇 분~수십 분씩 이어지는 구간의 사슬이다(weatherSpanAt).
 * 무지개는 봄·여름에 비가 그칠 때 잠깐 뜬다. v51까지는 'sun' | 'rain' 두 가지였다(옛 세이브의 던지기 조건에 남아 있을 수 있다)
 */
export type Weather = 'sun' | 'rainbow' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'downpour' | 'thunder' | 'snow' | 'blizzard'
/** 날씨 묶음: 맑은 날(맑음·무지개·흐림·안개), 비·눈(가랑비~눈보라), 궂은 날(폭우·뇌우·눈보라) */
export type WeatherGroup = 'clear' | 'wet' | 'storm'
/** 어종·과제 조건: 날씨 하나 또는 묶음 하나 */
export type WeatherCond = Weather | WeatherGroup
export type Conditions = { gameMinute: number; gameDay: number; season: Season; weather: Weather }

export const KST_OFFSET_MS = 9 * 3_600_000
export const GAME_DAY_MS = 1_440_000
// 첫 봄이 시작되는 시각 (KST 2026-11-23 00:00)
export const SEASON_ANCHOR_MS = Date.UTC(2026, 10, 22, 15, 0, 0)

const WEEK_MS = 604_800_000
const DAY_MS = 86_400_000
const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter']

export const SEASON_NAMES: Record<Season, string> = {
  spring: '봄',
  summer: '여름',
  autumn: '가을',
  winter: '겨울',
}

export const WEATHERS: readonly Weather[] = ['sun', 'rainbow', 'cloudy', 'fog', 'drizzle', 'rain', 'downpour', 'thunder', 'snow', 'blizzard']
export const WEATHER_NAMES: Record<Weather, string> = {
  sun: '맑음', rainbow: '무지개', cloudy: '흐림', fog: '안개', drizzle: '가랑비', rain: '비', downpour: '폭우', thunder: '뇌우', snow: '눈', blizzard: '눈보라',
}
export const WEATHER_COND_NAMES: Record<WeatherCond, string> = { ...WEATHER_NAMES, clear: '맑은 날', wet: '비·눈', storm: '궂은 날' }
export const WEATHER_GROUPS: Record<WeatherGroup, readonly Weather[]> = {
  clear: ['sun', 'rainbow', 'cloudy', 'fog'],
  wet: ['drizzle', 'rain', 'downpour', 'thunder', 'snow', 'blizzard'],
  storm: ['downpour', 'thunder', 'blizzard'],
}

/** 날씨 w가 조건 c(날씨 하나 또는 묶음)를 만족하는가 */
export function weatherIs(w: Weather, c: WeatherCond): boolean {
  return c === 'clear' || c === 'wet' || c === 'storm' ? WEATHER_GROUPS[c].includes(w) : w === c
}
/** 비·눈 묶음(가랑비·비·폭우·뇌우·눈·눈보라) */
export function isWet(w: Weather): boolean {
  return WEATHER_GROUPS.wet.includes(w)
}

// 음수에도 0 이상을 돌려주는 나머지
function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

// ---------------------------------------------------------------- 날씨 사슬
/** 한 번 이어지는 길이(실제 초) [최소, 최대]. 그 사이 균등 */
export const WEATHER_SECONDS: Record<Weather, readonly [number, number]> = {
  sun: [900, 2700],
  rainbow: [180, 360],
  cloudy: [600, 1800],
  fog: [360, 900],
  drizzle: [480, 1200],
  rain: [600, 1500],
  downpour: [300, 720],
  thunder: [240, 600],
  snow: [600, 1800],
  blizzard: [300, 720],
}
/** 다음에 올 수 있는 날씨(이웃). 그 계절에 없는 날씨는 빼고, 바로 전 날씨로는 곧장 되돌아가지 않는다(남는 게 없으면 허용) */
export const WEATHER_NEXT: Record<Weather, readonly Weather[]> = {
  sun: ['cloudy', 'fog', 'downpour'],
  rainbow: [],
  cloudy: ['sun', 'drizzle', 'rain', 'fog', 'snow'],
  fog: ['sun', 'cloudy', 'drizzle'],
  drizzle: ['rain', 'cloudy', 'sun'],
  rain: ['drizzle', 'downpour', 'cloudy'],
  downpour: ['thunder', 'rain'],
  thunder: ['rain', 'cloudy'],
  snow: ['cloudy', 'blizzard', 'sun'],
  blizzard: ['snow', 'cloudy'],
}
/**
 * 계절별 끌림(다음 날씨를 고르는 가중치, 0이면 그 계절에 없다). 사슬을 돌려 WEATHER_SHARE에 맞춘 값
 * (clock.test가 계절마다 400일을 돌려 비율이 WEATHER_SHARE와 ±3%p 안인지 본다. 표를 바꾸면 이 값을 다시 맞춘다)
 */
export const WEATHER_PULL: Record<Season, Partial<Record<Weather, number>>> = {
  spring: { sun: 414, cloudy: 242, fog: 1000, drizzle: 362, rain: 215, downpour: 170, thunder: 6 },
  summer: { sun: 1000, cloudy: 126, fog: 263, drizzle: 310, rain: 136, downpour: 788, thunder: 658 },
  autumn: { sun: 1000, cloudy: 73, fog: 191, drizzle: 57, rain: 149, downpour: 11 },
  winter: { sun: 404, cloudy: 610, fog: 398, snow: 731, blizzard: 1000 },
}
/**
 * 계절별 날씨가 차지하는 시간 비율(%) 목표(기획안 날씨 표). 맑음은 무지개를 함께 센다.
 * 하루 첫 날씨를 이 비율로 뽑고, econSim이 조건 평균에 쓴다
 */
export const WEATHER_SHARE: Record<Season, Partial<Record<Weather, number>>> = {
  spring: { sun: 36, cloudy: 22, fog: 12, drizzle: 15, rain: 11, downpour: 3, thunder: 1 },
  summer: { sun: 37, cloudy: 17, fog: 4, drizzle: 9, rain: 15, downpour: 11, thunder: 8 },
  autumn: { sun: 46, cloudy: 22, fog: 13, drizzle: 11, rain: 7, downpour: 1 },
  winter: { sun: 31, cloudy: 35, fog: 9, snow: 20, blizzard: 6 },
}
/** 무지개: 이 계절에 비 계열(가랑비·비·폭우·뇌우)이 맑음·흐림으로 넘어갈 때 이 확률로 그 사이에 뜬다(봄·여름 하루 약 8~9번) */
export const RAINBOW_SEASONS: readonly Season[] = ['spring', 'summer']
export const RAINBOW_CHANCE = 0.5

/** 날씨 한 구간. from·to는 실제 시각(ms), [from, to) */
export type WeatherSpan = { weather: Weather; from: number; to: number }

// 32비트 정수 해시 → [0, 1). day·i·k가 같으면 늘 같은 값
function unit(day: number, i: number, k: number): number {
  let h = Math.imul(day | 0, 0x9e3779b1) ^ Math.imul((i | 0) + 0x632be5ab, 0x85ebca77) ^ Math.imul((k | 0) + 0x27d4eb2f, 0xc2b2ae3d)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h = (h ^ (h >>> 16)) >>> 0
  return h / 4_294_967_296
}
function pick(options: readonly Weather[], weights: Partial<Record<Weather, number>>, u: number): Weather {
  const total = options.reduce((a, w) => a + (weights[w] ?? 0), 0)
  let x = u * total
  for (const w of options) {
    x -= weights[w] ?? 0
    if (x < 0) return w
  }
  return options[options.length - 1]
}
function durationOf(w: Weather, u: number): number {
  const [lo, hi] = WEATHER_SECONDS[w]
  return (lo + Math.floor(u * (hi - lo + 1))) * 1000
}

/** KST 날짜 번호(KST 자정부터 센 날)의 계절. 계절은 KST 월요일 0시에 바뀌어 하루 안에서는 같다 */
export function seasonAt(nowMs: number): Season {
  return SEASONS[mod(Math.floor((nowMs - SEASON_ANCHOR_MS) / WEEK_MS), 4)]
}

/** 첫 봄부터 센 계절 주 번호(KST 월요일 0시마다 1씩). 계절 도감(seasonDex.ts)이 이 번호로 주마다 새로 연다 */
export function seasonWeek(nowMs: number): number {
  return Math.floor((nowMs - SEASON_ANCHOR_MS) / WEEK_MS)
}
/** 계절 주 번호의 계절 */
export const seasonOfWeek = (week: number): Season => SEASONS[mod(week, 4)]
/** 계절 주 번호가 끝나는 시각(다음 계절이 시작하는 시각) */
export const seasonWeekEnd = (week: number): number => SEASON_ANCHOR_MS + (week + 1) * WEEK_MS

const dayCache = new Map<number, readonly WeatherSpan[]>()
/**
 * KST 날짜 하나(0시~24시)의 날씨 구간들. 사슬은 KST 0시마다 그 계절 비율로 뽑은 날씨에서 새로 시작한다(앞날과 0시에 끊길 수 있다).
 * 하루 60~90구간이라 계산이 가볍고, 최근 며칠은 캐시한다(결과는 시각만의 함수)
 */
export function weatherDay(kstDay: number): readonly WeatherSpan[] {
  const hit = dayCache.get(kstDay)
  if (hit) return hit
  const start = kstDay * DAY_MS - KST_OFFSET_MS
  const end = start + DAY_MS
  const season = seasonAt(start)
  const pull = WEATHER_PULL[season]
  const rainbow = RAINBOW_SEASONS.includes(season)
  const out: WeatherSpan[] = []
  let i = 0
  let w = pick(WEATHERS.filter((x) => (WEATHER_SHARE[season][x] ?? 0) > 0), WEATHER_SHARE[season], unit(kstDay, 0, 1))
  let prev: Weather | null = null
  let t = start
  const push = (weather: Weather, u: number) => {
    const to = Math.min(end, t + durationOf(weather, u))
    out.push({ weather, from: t, to })
    t = to
  }
  while (t < end) {
    i++
    push(w, unit(kstDay, i, 2))
    if (t >= end) break
    const near = WEATHER_NEXT[w].filter((x) => (pull[x] ?? 0) > 0)
    const fresh = near.filter((x) => x !== prev)
    const next = pick(fresh.length ? fresh : near, pull, unit(kstDay, i, 3))
    if (rainbow && isWet(w) && (next === 'sun' || next === 'cloudy') && unit(kstDay, i, 4) < RAINBOW_CHANCE) {
      push('rainbow', unit(kstDay, i, 5))
      if (t >= end) break
    }
    prev = w
    w = next
  }
  if (dayCache.size > 8) dayCache.delete(dayCache.keys().next().value as number)
  dayCache.set(kstDay, out)
  return out
}

function kstDayOfMs(nowMs: number): number {
  return Math.floor((nowMs + KST_OFFSET_MS) / DAY_MS)
}

/** 그 시각의 날씨 구간 */
export function weatherSpanAt(nowMs: number): WeatherSpan {
  const spans = weatherDay(kstDayOfMs(nowMs))
  let lo = 0
  let hi = spans.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (spans[mid].from <= nowMs) lo = mid
    else hi = mid - 1
  }
  return spans[lo]
}

/** 그 시각의 날씨 */
export function weatherAt(nowMs: number): Weather {
  return weatherSpanAt(nowMs).weather
}

/**
 * 일기예보: 지금 구간부터 untilMs까지 걸치는 구간들(날이 바뀌어도 이어서). KST 0시에서 같은 날씨가 이어지면 한 구간으로 합친다
 */
export function forecast(nowMs: number, untilMs: number): WeatherSpan[] {
  const out: WeatherSpan[] = []
  let day = kstDayOfMs(nowMs)
  for (;;) {
    for (const s of weatherDay(day)) {
      if (s.to <= nowMs) continue
      if (s.from >= untilMs) return out
      const last = out[out.length - 1]
      if (last && last.weather === s.weather && last.to === s.from) out[out.length - 1] = { ...last, to: s.to }
      else out.push(s)
    }
    day++
  }
}

export function conditionsAt(nowMs: number): Conditions {
  const kst = nowMs + KST_OFFSET_MS
  const gameMinute = mod(Math.floor(kst / 1000), 1440)
  const gameDay = Math.floor(kst / GAME_DAY_MS)
  return { gameMinute, gameDay, season: seasonAt(nowMs), weather: weatherAt(nowMs) }
}

/** 그 맵에서 보이는 날씨: 늘 눈 맵(산정 호수)에서는 가랑비·비가 눈, 폭우가 눈보라로 보인다 */
export function shownWeather(w: Weather, snowy: boolean): Weather {
  if (!snowy) return w
  return w === 'drizzle' || w === 'rain' ? 'snow' : w === 'downpour' ? 'blizzard' : w
}

// 눈이 내리는가(HUD 아이콘·내리는 입자). 눈·눈보라, 그리고 v51 세이브에 남은 겨울 'rain'(그때는 겨울 비가 눈으로 보였다)
export function isSnow(cond: Conditions): boolean {
  return cond.weather === 'snow' || cond.weather === 'blizzard' || (cond.season === 'winter' && isWet(cond.weather))
}

// [시작시, 끝시) 구간 안인가. 끝이 시작보다 작으면 자정을 넘는 구간.
export function inHours(gameMinute: number, hours: readonly [number, number]): boolean {
  const [from, to] = hours
  const h = gameMinute / 60
  return from <= to ? h >= from && h < to : h >= from || h < to
}

// 20:00~4:59 는 밤
export function isNight(gameMinute: number): boolean {
  return inHours(gameMinute, [20, 5])
}

// 어둠 정도 0~1. 18~20시 0→1, 20~5시 1, 5~6시 1→0.
export function nightLevel(gameMinute: number): number {
  const h = gameMinute / 60
  if (h >= 18 && h < 20) return (h - 18) / 2
  if (h >= 20 || h < 5) return 1
  if (h < 6) return 6 - h
  return 0
}

// 'HH:MM', 분은 10분 단위 내림
export function formatClock(gameMinute: number): string {
  const hh = Math.floor(gameMinute / 60)
  const mm = Math.floor((gameMinute % 60) / 10) * 10
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

// ---------------------------------------------------------------- 물때 (낚시 5부)
// 게임 시각의 고정 구간: 썰물 2~6시·14~18시(하루 두 번, 4시간씩). 나머지는 밀물.
export type Tide = 'low' | 'high'
export const LOW_TIDE_HOURS: readonly (readonly [number, number])[] = [[2, 6], [14, 18]]

export function tideAt(gameMinute: number): Tide {
  const m = mod(gameMinute, 1440)
  return LOW_TIDE_HOURS.some((h) => inHours(m, h)) ? 'low' : 'high'
}

/** 다음에 물때가 바뀌는 게임 분(0~1439). HUD·지도 문구용 */
export function nextTideChange(gameMinute: number): number {
  const m = mod(gameMinute, 1440)
  const edges = LOW_TIDE_HOURS.flatMap(([from, to]) => [from * 60, to * 60]).sort((a, b) => a - b)
  return edges.find((e) => e > m) ?? edges[0]
}

/** 안개 짙기 0~0.75: 기본 0.35 + 밤 0.25 × nightLevel + 비 0.15 */
export function fogDensity(cond: Conditions): number {
  return Math.min(0.75, 0.35 + 0.25 * nightLevel(cond.gameMinute) + (isWet(cond.weather) ? 0.15 : cond.weather === 'fog' ? 0.1 : 0))
}
