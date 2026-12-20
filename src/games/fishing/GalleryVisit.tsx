import { useContext, useEffect, useRef, useState } from 'react'
import { worldPlayers, worldVisit, type WorldPlayer } from '../../lib/api.ts'
import { RankPortrait } from './Avatar.tsx'
import { FishIcon } from './FishIcon.tsx'
import { ItemArt } from './ItemIcon.tsx'
import { RARITY_NAMES, SPECIES } from './data.ts'
import { fishDisplayName } from './fishName.ts'
import { EXPANSIONS, SPECIAL_IDS, THEMES, type PublicGallery } from './gallery.ts'
import { HALL2_PEDESTALS } from './maps/hall2.ts'
import './galleryVisit.css'

export type GalleryDestinations = {
  gameId: string
  currentOwner?: Pick<WorldPlayer, 'id' | 'handle'>
  onVisit(owner: Pick<WorldPlayer, 'id' | 'handle'>, gallery: PublicGallery): void
}

// 얼굴을 한꺼번에 모두 그리지 않고, 검색은 전체 목록에서 한다.
const PAGE_SIZE = 12

export function GalleryVisitors({ gameId, currentOwner, onVisit, onBack }: GalleryDestinations & { onBack(): void }) {
  const [players, setPlayers] = useState<WorldPlayer[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [pending, setPending] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const request = useRef(0)

  useEffect(() => {
    let active = true
    setLoadFailed(false)
    setPlayers(null)
    setPending(null)
    setFailed(null)
    // 섬을 고르지 않은 플레이어도 전시관은 사용할 수 있다.
    worldPlayers(gameId, 'dex').then(
      (list) => { if (active) setPlayers(list) },
      () => { if (active) setLoadFailed(true) },
    )
    return () => {
      active = false
      request.current++
    }
  }, [gameId, retry])

  async function visit(p: WorldPlayer) {
    const ticket = ++request.current
    setPending(p.id)
    setFailed(null)
    try {
      const { owner, view } = await worldVisit<{ gallery?: PublicGallery }>(gameId, p.id)
      if (ticket !== request.current) return
      if (owner.id !== p.id || !view?.gallery) {
        setFailed(p.id)
        return
      }
      onVisit({ id: p.id, handle: owner.handle || p.handle }, view.gallery)
    } catch {
      if (ticket === request.current) setFailed(p.id)
    } finally {
      if (ticket === request.current) setPending(null)
    }
  }

  const term = query.trim().toLowerCase()
  const matches = players?.filter((p) => p.handle.toLowerCase().includes(term)) ?? []
  return (
    <section className="fish-panel-body fish-gallery-visits" aria-label="전시관 찾기">
      <div className="fish-boat-dests">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { request.current++; onBack() }}>뒤로</button>
        {!!players?.length && (
          <input type="search" className="input" placeholder="아이디 검색" aria-label="아이디 검색" value={query}
            disabled={pending !== null} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE_SIZE) }} />
        )}
      </div>
      {loadFailed ? (
        <div className="fish-shop-sell">
          <p className="fish-shop-note" role="status">전시관 목록을 불러오지 못했습니다.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRetry(retry + 1)}>다시 시도</button>
        </div>
      ) : !players ? <p className="muted" role="status">전시관을 찾고 있습니다.</p>
        : players.length === 0 ? <p className="muted" role="status">아직 방문할 전시관이 없습니다.</p>
        : matches.length === 0 ? <p className="muted" role="status">일치하는 아이디가 없습니다.</p>
        : (
          <ul className="fish-boat-friends" aria-label="방문할 전시관">
            {matches.slice(0, limit).map((p) => (
              <li key={p.id}>
                <button type="button" className="btn btn-ghost btn-sm" disabled={pending !== null || currentOwner?.id === p.id}
                  aria-current={currentOwner?.id === p.id ? 'location' : undefined} onClick={() => void visit(p)}>
                  <RankPortrait data={p.avatar} scale={3} />
                  <span>{p.handle}의 전시관</span>
                  {currentOwner?.id === p.id && <small aria-hidden="true">관람 중</small>}
                </button>
                {pending === p.id && <p className="muted" role="status">전시관을 불러오고 있습니다.</p>}
                {failed === p.id && <p className="fish-shop-note" role="status">전시관에 갈 수 없습니다. 다시 시도해 주세요.</p>}
              </li>
            ))}
          </ul>
        )}
      {matches.length > limit && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLimit(limit + PAGE_SIZE)}>더 보기 ({limit}/{matches.length})</button>
      )}
    </section>
  )
}

type VisitedProps = {
  handle: string
  gallery: PublicGallery
  onReturn(): void
}

/** 주인이 전시 중인 모습만 보여 준다. 방문자의 도감이나 전시 설정과는 독립적이다. */
export function VisitedGallery({ handle, gallery, onReturn }: VisitedProps) {
  const models = useContext(ItemArt)
  const theme = THEMES.find((t) => t.id === gallery.theme)
  const displayed = Object.keys(HALL2_PEDESTALS).filter((id) => gallery.exhibits.includes(id))
  return (
    <section className="fish-panel-body fish-gallery-visits" aria-label={`${handle}의 전시관`}>
      <div className="fish-boat-dests">
        <button type="button" className="btn btn-primary btn-sm" onClick={onReturn}>내 전시관으로</button>
      </div>
      <p className="muted">전시 {displayed.length}/{SPECIAL_IDS.length} · 확장 {gallery.expansions}/{EXPANSIONS.length}{theme && ` · ${theme.name} 테마`}</p>
      {displayed.length === 0 ? <p>아직 전시한 물고기가 없습니다.</p> : (
        <ul className="fish-rods fish-gallery-list" aria-label="전시 중인 물고기">
          {displayed.map((id) => {
            const s = SPECIES.find((x) => x.id === id)!
            const shiny = gallery.shinyExhibits?.includes(id)
            return (
              <li key={id} className="fish-rod">
                <FishIcon id={id} models={models} shiny={shiny} />
                <div className="fish-rod-info">
                  <strong>{fishDisplayName(s.name, shiny)}</strong>
                  <span className="muted">{RARITY_NAMES[s.rarity]}</span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
