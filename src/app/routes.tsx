import { Route, Routes } from 'react-router-dom'
import { LoginPage } from '../platform/auth/LoginPage.tsx'
import { WelcomePage } from '../platform/auth/WelcomePage.tsx'
import { RequireAdmin, RequireApproved } from '../platform/auth/Guard.tsx'
import { Layout } from '../platform/layout/Layout.tsx'
import { AdminPage } from '../platform/admin/AdminPage.tsx'
import { LeaderboardPage } from '../platform/leaderboard/LeaderboardPage.tsx'
import { SuggestPage } from '../platform/suggest/SuggestPage.tsx'
import { BoardListPage } from '../platform/board/BoardListPage.tsx'
import { BoardDocPage } from '../platform/board/BoardDocPage.tsx'
import { ProfilePage } from '../platform/profile/ProfilePage.tsx'
import { HomePage } from '../platform/home/HomePage.tsx'
import { GamesPage } from '../platform/games/GamesPage.tsx'
import { DailyPage } from '../platform/games/DailyPage.tsx'
import { FreePage } from '../platform/games/FreePage.tsx'
import { ContestListPage } from '../platform/contests/ContestListPage.tsx'
import { ContestNewPage } from '../platform/contests/ContestNewPage.tsx'
import { ContestPage } from '../platform/contests/ContestPage.tsx'
import { ContestItemPage } from '../platform/contests/ContestItemPage.tsx'
import { JoinPage } from '../platform/contests/JoinPage.tsx'
import { DuelHomePage } from '../platform/duel/DuelHomePage.tsx'
import { DuelMatchPage } from '../platform/duel/DuelMatchPage.tsx'
import { DuelLocalPage } from '../platform/duel/DuelLocalPage.tsx'
import { DuelSoloPage } from '../platform/duel/DuelSoloPage.tsx'
import { MultiHomePage } from '../platform/multi/MultiHomePage.tsx'
import { MultiRoomPage } from '../platform/multi/MultiRoomPage.tsx'
import { MultiJoinPage } from '../platform/multi/MultiJoinPage.tsx'
import { MultiPracticePage } from '../platform/multi/MultiPracticePage.tsx'
import { TimeAttackPage } from '../platform/multi/TimeAttackPage.tsx'
import { Navigate, useParams } from 'react-router-dom'
import { DuelPracticePage } from '../platform/duel/DuelPracticePage.tsx'
import { getMulti } from '../games/index.ts'
import { WorldPage } from '../platform/world/WorldPage.tsx'
import { DuelJoinPage } from '../platform/duel/DuelJoinPage.tsx'
import { PublicViewPage } from '../platform/public/PublicViewPage.tsx'

/** 옛 타임어택 주소(멀티 탭 아래)는 게임 탭의 스피드 개인전으로 */
function TimeAttackMoved() {
  const { game = '' } = useParams()
  return <Navigate to={`/play/${game}/time-attack`} replace />
}

/** 실시간 대전 연습. 멀티로 옮긴 게임(레이싱)의 옛 주소는 타임어택으로 보낸다 */
function PracticeMoved() {
  const { game = '' } = useParams()
  if (getMulti(game)) return <Navigate to={`/play/${game}/time-attack`} replace />
  return <DuelPracticePage />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/welcome" element={<WelcomePage />} />
      {/* 로그인 없이 누구나 여는 보기 전용 화면(manifest publicView) */}
      <Route path="/view/:game" element={<PublicViewPage />} />
      <Route element={<RequireApproved><Layout /></RequireApproved>}>
        <Route path="/" element={<HomePage />} />
        <Route path="/games" element={<GamesPage />} />
        <Route path="/play/:game/daily" element={<DailyPage />} />
        <Route path="/play/:game/free" element={<FreePage />} />
        <Route path="/play/:game/time-attack" element={<TimeAttackPage />} />
        <Route path="/play/:game/practice" element={<MultiPracticePage />} />
        <Route path="/contests" element={<ContestListPage />} />
        <Route path="/contests/new" element={<ContestNewPage />} />
        <Route path="/contests/:id" element={<ContestPage />} />
        <Route path="/contests/:id/:position" element={<ContestItemPage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/duel" element={<DuelHomePage />} />
        <Route path="/duel/join/:code" element={<DuelJoinPage />} />
        <Route path="/duel/local/:game" element={<DuelLocalPage />} />
        <Route path="/duel/solo/:game" element={<DuelSoloPage />} />
        <Route path="/duel/practice/:game" element={<PracticeMoved />} />
        <Route path="/duel/:id" element={<DuelMatchPage />} />
        <Route path="/multi" element={<MultiHomePage />} />
        <Route path="/multi/join/:code" element={<MultiJoinPage />} />
        <Route path="/multi/time-attack/:game" element={<TimeAttackMoved />} />
        <Route path="/multi/:id" element={<MultiRoomPage />} />
        <Route path="/world/:game" element={<WorldPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/board" element={<BoardListPage />} />
        <Route path="/board/:id" element={<BoardDocPage />} />
        <Route path="/suggest" element={<SuggestPage />} />
        <Route path="/u/:handle" element={<ProfilePage />} />
        <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
      </Route>
    </Routes>
  )
}
