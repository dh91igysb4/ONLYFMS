import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { decodeFace, encodeFace, preset } from '../portrait-settings.mjs'
import { FaceEditor } from '../../src/games/fishing/FaceEditor.tsx'
import { WearThumbnail } from '../../src/games/fishing/WearThumbnail.tsx'
import { FittingPreview } from '../../src/games/fishing/FittingPreview.tsx'
import { decodeOutfit } from '../../src/games/fishing/outfit.ts'
import { WEAR, WEAR_SLOTS, SLOT_NAMES, DEFAULT_OUTFIT, unlockText, wearItem, type Outfit, type WearSlot } from '../../src/games/fishing/wardrobe.ts'
import '../../src/games/fishing/fitting.css'
import './dressing.css'

const params = new URLSearchParams(location.hash.startsWith('#?') ? location.hash.slice(1) : location.search)
const original = encodeFace(preset())
const start = decodeFace(params.get('face') ?? '') ?? preset(params.get('from'))
const label = (slot: WearSlot, outfit: Outfit) => wearItem(slot, outfit[slot])!.name
const hair = (slot: WearSlot) => slot === 'hair' || slot === 'hairColor'
const query = (face: string, outfit: Outfit) => '?' + new URLSearchParams({ face, wear: JSON.stringify(outfit) })

function Dressing() {
  const [slot, tab] = useState<WearSlot>('top')
  const [wear, put] = useState<Outfit>(() => decodeOutfit(params.get('wear') ?? '{}'))
  const [face, apply] = useState(encodeFace(start))
  const [editing, edit] = useState(false)
  const [angle, rotate] = useState(-12)
  const [close, zoom] = useState(false)
  const [bare, uncover] = useState(false)
  const [compare, resetView] = useState(false)
  const [copied, copy] = useState('')
  const current = wearItem(slot, wear[slot])!
  const choice = compare ? DEFAULT_OUTFIT : bare ? { ...wear, hat: 'none' } : wear
  const search = query(face, wear)
  useEffect(() => {
    // A file URL cannot change its query via replaceState in some browsers.
    history.replaceState(null, '', location.protocol === 'file:' ? '#' + search : search)
    copy('')
  }, [search])
  function pick(next: WearSlot) {
    tab(next); uncover(false); resetView(false)
    zoom(hair(next) || next === 'hat')
    rotate(next === 'hair' ? -39 : next === 'rodSkin' ? 49 : -12)
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText(face); copy('얼굴 코드를 복사했어요.') }
    catch { copy(face) }
  }
  return <main>
    <header>
      <div><small>펨타듀 밸리</small><h1>{editing ? '얼굴 편집' : '3D 옷장'}</h1></div>
      {!editing && <div className="actions">
        <button className="btn" onClick={() => { put(DEFAULT_OUTFIT); apply(original); pick('top') }}>기본으로</button>
        <a className="btn btn-primary" href={'../../shore.html' + search + '#walk?tilt=24&yaw=0'}>이 모습으로 산책 ↗</a>
      </div>}
    </header>
    {editing ? <FaceEditor outfit={wear} code={face} sample onSave={async value => { apply(value); return true }}
      onCancel={() => edit(false)} /> :
    <div className="layout">
      <section className="stage">
        <FittingPreview outfit={choice} faceCode={compare ? original : face} angle={angle} close={close}
          rod={!close && slot === 'rodSkin'} label="옷차림 3D 미리보기" onRotate={rotate} />
        <div className="turns">
          <button className="btn" onClick={() => rotate(angle - 45)} aria-label="왼쪽으로 돌리기">↶</button>
          <button className="btn" onClick={() => rotate(0)}>정면</button>
          <button className="btn" onClick={() => rotate(angle + 45)} aria-label="오른쪽으로 돌리기">↷</button>
          <button className="btn" onClick={() => zoom(!close)}>{close ? '전신' : '얼굴 확대'}</button>
        </div>
        <div className="stage-top">
          <button className="btn" aria-pressed={compare} onClick={() => resetView(!compare)}>{compare ? '내 모습 보기' : '기본과 비교'}</button>
          {hair(slot) && wear.hat !== 'none' && !compare && <button className="btn" aria-pressed={bare} onClick={() => uncover(!bare)}>{bare ? '모자 보기' : '모자 숨기기'}</button>}
        </div>
      </section>
      <section className="controls">
        <div className="summary">
          <div><small>선택한 {SLOT_NAMES[slot]}</small><h2>{current.name}</h2></div>
          <button className="btn" onClick={() => { edit(true); resetView(false) }}>얼굴 편집</button>
        </div>
        <nav aria-label="옷장 부위">
          {WEAR_SLOTS.map(s => <button type="button" className="btn" key={s} aria-pressed={s === slot} onClick={() => pick(s)}>{SLOT_NAMES[s]}</button>)}
        </nav>
        <div className="tiles" key={slot}>
          {WEAR.map(w => w.slot !== slot ? null : <button type="button" key={w.id} aria-pressed={w.id === wear[slot]}
            onClick={() => { put({ ...wear, [slot]: w.id }); resetView(false) }}>
            <WearThumbnail item={w} />
            <span>{w.name}</span>
          </button>)}
        </div>
        <p>{current.unlock ? unlockText(current.unlock) : current.price ? '옷 가게 · '+current.price.toLocaleString('ko-KR')+' JWD' : '기본 지급'}
          {hair(slot) && wear.hat !== 'none' && ' · 모자를 숨기면 머리 전체가 보여요.'}</p>
      </section>
    </div>}
    {!editing && <div className="record">
      <p>{WEAR_SLOTS.map(s => label(s, wear)).join(' · ')}</p>
      <button className="btn" onClick={copyCode}>얼굴 코드 복사</button>
      <a className="btn" href={'fishing.html' + search + '#play/clownfish'}>이 모습으로 낚시 보기 ↗</a>
      {copied && <output>{copied}</output>}
    </div>}
    <footer>미리보기에서는 모든 품목을 입어볼 수 있어요. 본편의 구매 내역과 저장 데이터는 바뀌지 않아요.</footer>
  </main>
}
createRoot(document.getElementById('app')!).render(<Dressing />)
