// 내 밸리 창(밸리 UI 2026-12-08): 내 섬·농장·폐광 진행과 오늘 할 일을 한 창에 모은다. 보기 전용이고,
// 아직 열지 않은 곳은 가는 길을 알려 준다. 값은 valley.ts가 화면 값(View)만으로 요약한다.
import type { View } from './logic.ts'
import { valleySummary } from './valley.ts'
import { mineOn } from './research.ts'

type Props = { view: Pick<View, 'isle' | 'farm' | 'mine'>; now: number; farmOn: boolean }

function Card({ title, children, done }: { title: string; children: React.ReactNode; done?: boolean }) {
  return (
    <section className={`fish-valley-card${done ? ' fish-valley-card-ready' : ''}`} aria-label={title}>
      <h4 className="fish-panel-sub">{title}</h4>
      {children}
    </section>
  )
}

export function ValleyPanel({ view, now, farmOn }: Props) {
  const v = valleySummary(view, now)
  const todo: string[] = []
  if (v.farm && v.farm.ready > 0) todo.push(`밭에 다 자란 작물 ${v.farm.ready}칸`)
  if (v.farm && v.farm.animalsReady > 0) todo.push(`거둘 생산물이 있는 가축 ${v.farm.animalsReady}마리`)
  if (v.farm && v.farm.jobsDone > 0) todo.push(`다 된 설비 일 ${v.farm.jobsDone}개`)
  if (v.farm && v.farm.empty > 0) todo.push(`빈 밭 ${v.farm.empty}칸`)
  if (v.isle && v.isle.chopped < v.isle.trees) todo.push(`숲에서 오늘 벨 나무 ${v.isle.trees - v.isle.chopped}그루`)
  return (
    <section className="fish-panel-body fish-valley" aria-label="내 밸리">
      <Card title="오늘 할 일" done={todo.length > 0}>
        {todo.length > 0 ? (
          <ul className="fish-valley-list">{todo.map((t) => <li key={t}>{t}</li>)}</ul>
        ) : (
          <p className="muted">{v.isle ? '지금 거둘 것이 없습니다' : '내 섬을 고르면 밸리 생활이 시작됩니다'}</p>
        )}
      </Card>
      <Card title="내 섬">
        {v.isle ? (
          <ul className="fish-valley-list">
            <li>{`${v.isle.name} · ${v.isle.house}`}{v.isle.houseLevel < v.isle.houseMax ? ` (${v.isle.houseLevel}/${v.isle.houseMax}단계)` : ' (최고 단계)'}</li>
            <li>{`개간 ${v.isle.cleared}/${v.isle.zones}구역`}</li>
            <li>{`도구 도끼 ${v.isle.tools.axe} · 곡괭이 ${v.isle.tools.pick} · 삽 ${v.isle.tools.shovel}단계`}</li>
            <li>{`오늘 벌목 ${v.isle.chopped}/${v.isle.trees}그루 (숲)`}</li>
          </ul>
        ) : (
          <p className="muted">아직 내 섬이 없습니다. 마을 선착장에서 배를 타고 섬을 고릅니다</p>
        )}
      </Card>
      {farmOn && (
        <Card title="농장">
          {v.farm ? (
            <ul className="fish-valley-list">
              <li>{`밭 ${v.farm.plots}칸 · 다 자람 ${v.farm.ready} · 자라는 중 ${v.farm.growing} · 빈 칸 ${v.farm.empty}`}</li>
              <li>{v.farm.animals > 0 ? `가축 ${v.farm.animals}마리 · 거둘 것 ${v.farm.animalsReady}마리` : '가축이 아직 없습니다'}</li>
              {(v.farm.jobsDone > 0 || v.farm.jobsRunning > 0) && <li>{`설비 일 다 됨 ${v.farm.jobsDone} · 돌아가는 중 ${v.farm.jobsRunning}`}</li>}
              <li>{`시설 ${v.farm.built}/${v.farm.facilities}`}</li>
            </ul>
          ) : (
            <p className="muted">{v.isle ? '내 섬 선착장에서 농장행 배를 타면 농장이 시작됩니다' : '내 섬을 고른 뒤 섬 선착장에서 농장으로 갈 수 있습니다'}</p>
          )}
        </Card>
      )}
      {mineOn() && (
        <Card title="폐광">
          {v.mine ? (
            <ul className="fish-valley-list">
              <li>{`가장 깊이 ${v.mine.deepest}/${v.mine.floors}층`}</li>
              <li>{`체력 ${v.mine.energy}/${v.mine.energyMax} · 폭탄 ${v.mine.bombs}개 · 가진 보석 ${v.mine.gems}개`}</li>
            </ul>
          ) : (
            <p className="muted">숲 동굴 안쪽 갱도 입구에서 내 섬 나무로 갱도를 보수하면 들어갈 수 있습니다</p>
          )}
        </Card>
      )}
    </section>
  )
}
