// 운영 농장 기능 플래그(2026-12-04 켬). 바꾸면 world를 다시 배포해야 서버도 따른다(CLAUDE.md).
// 끄는 길(feature_off)은 farm.logic.test.ts가 farmOn을 바꿔 끼워 본다.
import { describe, expect, it } from 'vitest'
import { FARM_FLAGS, farmOn } from './research.ts'

describe('농장 기능 플래그 운영 값', () => {
  it('farm 켜짐', () => {
    expect(FARM_FLAGS.farm).toBe(true)
    expect(farmOn()).toBe(true)
    expect(farmOn({ farm: false })).toBe(false)
  })
})
