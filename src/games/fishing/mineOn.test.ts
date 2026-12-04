// 운영 광산 기능 플래그(2026-12-04 켬). 바꾸면 world를 다시 배포해야 서버도 따른다(CLAUDE.md).
// 끄는 길(feature_off)은 mine 로직 시험이 mineOn을 바꿔 끼워 본다.
import { describe, expect, it } from 'vitest'
import { MINE_FLAGS, mineOn } from './research.ts'

describe('광산 기능 플래그 운영 값', () => {
  it('mine 켜짐', () => {
    expect(MINE_FLAGS.mine).toBe(true)
    expect(mineOn()).toBe(true)
    expect(mineOn({ mine: false })).toBe(false)
  })
})
