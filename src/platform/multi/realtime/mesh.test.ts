// N명 메시 연결(멀티 설계 §3): 좌석 쌍마다 직접 연결, 안 열린 쌍만 브로드캐스트 대체 경로(보내는 사람당 한 번).
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CONNECT_TIMEOUT_MS, RELAY_HZ } from '../../duel/realtime/peer.ts'
import { channelHub, rtcHub } from '../../duel/realtime/testFakes.ts'
import { meshChannelName, openMesh, type MeshLink } from './mesh.ts'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const settle = async (rounds = 4) => {
  for (let k = 0; k < rounds; k++) {
    for (let i = 0; i < 40; i++) await Promise.resolve()
    vi.advanceTimersByTime(40)
  }
  for (let i = 0; i < 40; i++) await Promise.resolve()
}
const bytes = (...v: number[]) => new Uint8Array(v).buffer
function inbox(m: MeshLink) {
  const out: [number, number[]][] = []
  m.onMessage((d, from) => out.push([from, Array.from(new Uint8Array(d))]))
  return out
}

function mesh(n: number, works: boolean | ((a?: string, b?: string) => boolean) = true) {
  const ch = channelHub()
  const rtc = rtcHub(works)
  const links = Array.from({ length: n }, (_, me) =>
    openMesh({ mySeat: me, seats: n, channel: ch.make(), rtc: (peer) => rtc.make(`${Math.min(me, peer)}-${Math.max(me, peer)}`) }))
  return { links, ch, rtc }
}

test('channel name is per round', () => {
  expect(meshChannelName('r1')).toBe('multi-rt:r1')
})

test('3 seats: every pair goes direct and messages carry the sender seat', async () => {
  const { links, ch } = mesh(3)
  const boxes = links.map(inbox)
  await settle()
  for (const l of links) for (let s = 0; s < 3; s++) if (s !== links.indexOf(l)) expect(l.status(s)).toBe('direct')
  links[1].send(bytes(7))
  await settle(1)
  expect(boxes[0]).toEqual([[1, [7]]])
  expect(boxes[2]).toEqual([[1, [7]]])
  expect(boxes[1]).toEqual([])
  // 모두 직접이면 대체 경로로 보내지 않는다
  expect(ch.sent.filter((m) => m.event === 'ms')).toEqual([])
})

test('one pair fails: only that pair uses the relay, others stay direct (Review Focus 5)', async () => {
  const { links, ch } = mesh(3, (a, b) => !(a === '0-2' && b === '0-2'))
  const boxes = links.map(inbox)
  await settle()
  vi.advanceTimersByTime(CONNECT_TIMEOUT_MS)
  await settle()
  expect(links[0].status(1)).toBe('direct')
  expect(links[0].status(2)).toBe('relay')
  expect(links[2].status(1)).toBe('direct')
  links[0].send(bytes(5))
  await settle(1)
  expect(boxes[1]).toEqual([[0, [5]]])
  expect(boxes[2]).toEqual([[0, [5]]])
  // 직접 연결된 1은 대체 경로 사본을 받지 않는다(한 번만)
  expect(ch.sent.filter((m) => m.event === 'ms').length).toBe(1)
})

test('relay is throttled to RELAY_HZ per sender and keeps the latest; urgent skips it', async () => {
  const { links } = mesh(2, false)
  const boxes = links.map(inbox)
  vi.advanceTimersByTime(CONNECT_TIMEOUT_MS)
  await settle()
  links[0].send(bytes(1))
  links[0].send(bytes(2))
  links[0].send(bytes(3))
  links[0].send(bytes(9), true)
  await settle(1)
  expect(boxes[1].map((x) => x[1][0])).toEqual([1, 9])
  vi.advanceTimersByTime(1000 / RELAY_HZ)
  await settle(1)
  expect(boxes[1].map((x) => x[1][0])).toEqual([1, 9, 3])
})

test('close stops everything', async () => {
  const { links } = mesh(2)
  await settle()
  const box = inbox(links[1])
  links[1].close()
  links[0].send(bytes(1))
  await settle(1)
  expect(box).toEqual([])
  expect(links[1].status(0)).toBe('closed')
})
