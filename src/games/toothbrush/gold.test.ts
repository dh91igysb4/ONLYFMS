// 자유 플레이 골드 균형 (밸리 경제 개편 설계 §7). 기준 플레이로 쉬지 않고 하면 시간당 econRate(0)(진행 배율 1배 하루 충전량) ±20%.
// 기준 출처: 운영 DB 2026-12-03 측정, 같은 사람·같은 게임 10분 안 연속 판 간격 (n=27).
// 기준 한 판 시간 = 간격 중앙값 82.9초, 기준 점수 = 평균 7.503점.
// minPlaySec = FREE_MIN_PLAY_SEC(3초): 모든 게임 공통. 하루 총액은 활동 한도가 막으므로 동시·스크립트 판만 막고, 빨리 맞힌 판은 깎지 않는다.
// 운영 값이 ±30% 넘게 벗어나면 수치 조정 PR (manifest·마이그레이션 함께).
import { describe, expect, it } from 'vitest'
import { FREE_AVG_PLAY_MAX, FREE_PLAY_CAP_MAX, econRate, hourlyGold, FREE_MIN_PLAY_SEC } from '../economy.ts'
import { playBot } from './bots.ts'
import { manifest } from './manifest.ts'

const AVG_SCORE = 7.503
const INTERVAL_SEC = 82.9
const MIN_PLAY_SEC = FREE_MIN_PLAY_SEC
const round10 = (x: number) => Math.round(x / 10) * 10

// 봇은 평균 플레이를 대표하지 않는다(운영 평균 7.5점보다 낮다). 로직 변경 감지용으로만 옛 측정값(aim 7.40·sweep 4.22의 평균 5.81)과 ±10%를 본다.
const BOT_SCORE = 5.81

describe('toothbrush 자유 플레이 골드', () => {
  const g = manifest.gold!
  it('기준 플레이 시간당 골드가 econRate(0) ±20%', () => {
    const h = hourlyGold(AVG_SCORE, INTERVAL_SEC, g.perPoint)
    const ref = econRate(0)
    expect(Math.abs(h - ref) / ref, `${h}`).toBeLessThanOrEqual(0.2)
  })
  it('기준 한 판 < FREE_AVG_PLAY_MAX, playCap = min(기준 한 판의 5배(10 단위), FREE_PLAY_CAP_MAX), minPlaySec = 측정값', () => {
    expect(Math.floor(AVG_SCORE * g.perPoint)).toBeLessThan(FREE_AVG_PLAY_MAX)
    expect(g.playCap).toBe(Math.min(round10(5 * Math.floor(AVG_SCORE * g.perPoint)), FREE_PLAY_CAP_MAX))
    expect(g.minPlaySec).toBe(MIN_PLAY_SEC)
  })
  it('봇 평균 점수가 옛 측정값의 ±10% (aim·sweep 시드 20개씩, 로직 변경 감지)', () => {
    const seeds = Array.from({ length: 20 }, (_, k) => new Uint8Array(16).fill(k + 1))
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
    const v = (avg(seeds.map((s) => playBot('aim', s))) + avg(seeds.map((s) => playBot('sweep', s)))) / 2
    expect(Math.abs(v - BOT_SCORE) / BOT_SCORE, `${v}`).toBeLessThanOrEqual(0.1)
  })
})
