import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useFreeQueueFlush } from '../games/freeQueue.ts'
import { suggestionPendingCount } from '../suggest/adminApi.ts'
import { PrizeNotice } from '../wallet/PrizeNotice.tsx'
import { WalletBadge } from '../wallet/WalletBadge.tsx'
import { refreshWallet } from '../wallet/useWallet.ts'
import { walletEnabled } from '../wallet/enabled.ts'
import { Brand } from './Brand.tsx'
import { UserMenu } from './UserMenu.tsx'
import { ValleyButton } from './ValleyButton.tsx'
import { NavIcon, type NavIconName } from './NavIcon.tsx'

// 주 메뉴(설계 2026-12-08-fm24-default §3). PC는 왼쪽 세로 메뉴에 모두, 폰은 아래 탭 막대에 앞 4개 + 「더보기」(나머지)
const NAV: { to: string; label: string; icon: NavIconName }[] = [
  { to: '/', label: '홈', icon: 'home' },
  { to: '/games', label: '게임', icon: 'games' },
  { to: '/duel', label: '대전', icon: 'duel' },
  { to: '/multi', label: '멀티', icon: 'multi' },
  { to: '/leaderboard', label: '순위', icon: 'rank' },
  { to: '/contests', label: '대회', icon: 'contest' },
  { to: '/board', label: '게시판', icon: 'board' },
  { to: '/suggest', label: '제안', icon: 'suggest' },
]
const TABBAR_COUNT = 4

const inSection = (pathname: string, to: string) =>
  to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`)

function NavItem({ to, label, icon }: (typeof NAV)[number]) {
  return (
    <NavLink to={to} end={to === '/'} className="nav-item">
      <NavIcon name={icon} />
      <span className="nav-label">{label}</span>
    </NavLink>
  )
}

export function Layout() {
  const { profile } = useAuth()
  useFreeQueueFlush()
  const isAdmin = !!profile?.is_admin
  const approved = profile?.status === 'approved'
  // 지갑을 쓰는 게임이 등록돼 있을 때만 잔액을 읽고 보여 준다
  const showGold = approved && walletEnabled()
  const uid = profile?.id
  // 앱 로드(또는 사용자가 바뀔 때) my_wallet()을 부른다. 이후 갱신은 world 응답·각 화면이 맡는다(설계 §5.5).
  // my_wallet()은 끝난 대회 정산(settle_due, 설계 §8)도 맡으므로 지갑 화면이 보이지 않아도 승인 사용자면 언제나 부른다
  // (보이지 않는 동안 정산이 밀렸다가 지갑을 켜는 날 한꺼번에 들어와 그날 사이트 상한을 채우지 않게). 표시만 showGold로 가린다
  useEffect(() => {
    if (approved && uid) void refreshWallet()
  }, [approved, uid])
  const { pathname } = useLocation()
  const [pending, setPending] = useState(0)
  useEffect(() => {
    if (!isAdmin) return
    let alive = true
    suggestionPendingCount().then((n) => { if (alive) setPending(n) }).catch(() => {})
    return () => { alive = false }
  }, [isAdmin, pathname])
  // 폰 「더보기」 판: 경로가 바뀌거나 Esc를 누르면 닫는다
  const [moreOpen, setMoreOpen] = useState(false)
  useEffect(() => { setMoreOpen(false) }, [pathname])
  useEffect(() => {
    if (!moreOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [moreOpen])
  const place = NAV.find((n) => inSection(pathname, n.to))
  const extraActive = NAV.slice(TABBAR_COUNT).some((n) => inSection(pathname, n.to))
  return (
    <div className="layout">
      <header className="app-header">
        {/* 로고를 누르면 홈(게임 화면에서는 아래 탭 막대가 숨으므로 나가는 길) */}
        <Link to="/" className="app-brand"><Brand /></Link>
        {/* 위 막대 왼쪽 지금 화면 이름(FM 화면 제목 자리, PC만) */}
        <p className="app-place" aria-hidden="true">{place?.label}</p>
        <div className="header-right">
          {showGold && <WalletBadge />}
          {approved && <ValleyButton />}
          {profile?.handle && <UserMenu handle={profile.handle} isAdmin={isAdmin} adminPending={pending} />}
        </div>
      </header>
      <nav className={`nav${moreOpen ? ' is-more-open' : ''}`} aria-label="주 메뉴">
        {NAV.slice(0, TABBAR_COUNT).map((n) => <NavItem key={n.to} {...n} />)}
        <div className="nav-extra" id="nav-extra">
          {NAV.slice(TABBAR_COUNT).map((n) => <NavItem key={n.to} {...n} />)}
        </div>
        <button type="button" className={`nav-item nav-more${extraActive ? ' active' : ''}`}
          aria-expanded={moreOpen} aria-controls="nav-extra" onClick={() => setMoreOpen((o) => !o)}>
          <NavIcon name="more" />
          <span className="nav-label">더보기</span>
        </button>
      </nav>
      {moreOpen && <div className="nav-backdrop" aria-hidden="true" onClick={() => setMoreOpen(false)} />}
      <main className="page">
        {showGold && uid && <PrizeNotice uid={uid} />}
        <Outlet />
      </main>
    </div>
  )
}
