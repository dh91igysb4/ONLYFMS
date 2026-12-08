import { beforeEach, expect, test } from 'vitest'
import { SOUND_DEFAULT, loadSound, saveSound } from '../prefs.ts'

beforeEach(() => localStorage.clear())

test('소리 설정: 없으면 기본값, 저장한 값을 읽는다', () => {
  expect(loadSound()).toEqual(SOUND_DEFAULT)
  saveSound({ on: false, volume: 0.3, engine: 0 })
  expect(loadSound()).toEqual({ on: false, volume: 0.3, engine: 0 })
})

test('소리 설정: 깨진 값·범위 밖은 기본값·자르기', () => {
  localStorage.setItem('racer.sound', '{oops')
  expect(loadSound()).toEqual(SOUND_DEFAULT)
  localStorage.setItem('racer.sound', JSON.stringify({ on: 'yes', volume: 4, engine: -1 }))
  expect(loadSound()).toEqual({ on: SOUND_DEFAULT.on, volume: 1, engine: 0 })
})
