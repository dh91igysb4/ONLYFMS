import { useState } from 'react'
import { decodeFace, encodeFace, irisPalette, preset, randomFace, type FaceId } from '../../../valley-blockout/portrait-settings.mjs'
import { readFaceLink } from './portrait.ts'
import type { Outfit } from './wardrobe.ts'
import { FittingPreview } from './FittingPreview.tsx'

const ids = ['B', 'C', 'D', 'E', 'F'] as const
const sections = ['기본', '얼굴형', '눈', '눈썹', '코', '입', '꾸미기'] as const
const options = {
  body: ['보통', '가늘게', '다부지게', '아담하게', '길쭉하게'],
  shape: ['반듯한', '갸름한', '각진', '둥근', '타원형'],
  skin: ['살구빛', '복숭앗빛', '구릿빛', '밝은 베이지', '따뜻한 갈색'],
  eyes: ['일자', '아몬드', '깊은 눈', '처진 눈', '올라간 눈'],
  brows: ['일자', '아치', '도톰한', '처진 모양', '갈매기'],
  nose: ['둥근 코', '작은 코', '넓은 코', '들창코', '곧은 코'],
  mouth: ['일자', '미소', '도톰한 입', '작은 입', '한쪽 미소'],
}
const sliders = {
  eyeSize: '눈 크기', eyeGap: '눈 간격', eyeY: '눈 높이', eyeTilt: '눈꼬리',
  browY: '눈썹 높이', browTilt: '눈썹 각도', noseSize: '코 크기', noseY: '코 높이',
  mouthSize: '입 크기', mouthY: '입 높이', smile: '입꼬리',
}
const extras = { glasses: '둥근 안경', beard: '수염', freckles: '주근깨' }
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const irisNames = ['진갈색', '녹색', '올리브', '다갈색', '갈색', '검정', '파랑', '회녹색', '구리색', '호박색']

type Props = {
  outfit: Outfit
  code?: string
  busy?: boolean
  sample?: boolean
  onCancel(): void
  onSave(code: string): Promise<boolean>
}

export function FaceEditor({ outfit, code, busy, sample, onCancel, onSave }: Props) {
  const [initial] = useState(() => decodeFace(code) ?? preset())
  const [face, setFace] = useState(initial)
  const [section, setSection] = useState<typeof sections[number]>('기본')
  const [angle, rotate] = useState(0)
  const [close, setClose] = useState(true)
  const [hideHat, setHideHat] = useState(false)
  const [link, setLink] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const value = encodeFace(face)
  function choose(key: keyof typeof options, id: FaceId) {
    setFace({ ...face, [key]: id })
    setClose(key !== 'body')
  }
  function picks(key: keyof typeof options, title: string) {
    return <div role="group" aria-label={title}>
      <strong>{title}</strong>
      <div className="fish-fit-row">
        {ids.map((id, i) => <button type="button" className="btn btn-sm" key={id} aria-pressed={face[key] === id}
          onClick={() => choose(key, id)}>{options[key][i]}</button>)}
      </div>
    </div>
  }
  const adjust = (...list: (keyof typeof sliders)[]) => list.map(k =>
    <label key={k} className="fish-face-range">
      <span>{sliders[k]}</span>
      <input type="range" min={-5} max={5} step={1} value={face[k]} onChange={e => setFace({ ...face, [k]: Number(e.target.value) })} />
      <output>{face[k]}</output>
    </label>)
  function load() {
    const pasted = readFaceLink(link)
    const next = pasted && decodeFace(pasted)
    if (!next) { setError('얼굴 편집기의 링크나 얼굴 코드를 확인해 주세요.'); return }
    setFace(next); setLink(''); setError(''); setClose(true); rotate(0)
  }
  async function save() {
    setError(''); setSaving(true)
    try {
      if (await onSave(value)) { onCancel(); return }
    } catch { /* Keep the current draft visible for a retry. */ }
    setSaving(false)
    setError('얼굴을 저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.')
  }
  return (
    <div className="fish-face-editor">
      <div className="fish-face-preview">
        <FittingPreview outfit={hideHat ? { ...outfit, hat: 'none' } : outfit} faceCode={value} label="얼굴 편집 미리보기"
          angle={angle} onRotate={rotate} close={close} rod={false} />
        <div className="fish-fit-row">
          <button type="button" className="btn btn-sm" onClick={() => rotate((angle + 45) % 360)}>돌려 보기</button>
          <button type="button" className="btn btn-sm" onClick={() => setClose(!close)}>{close ? '전신' : '얼굴 확대'}</button>
          {outfit.hat !== 'none' && <button type="button" className="btn btn-sm" aria-pressed={hideHat}
            onClick={() => setHideHat(!hideHat)}>{hideHat ? '모자 보기' : '모자 숨기기'}</button>}
        </div>
      </div>
      <fieldset className="fish-face-controls" disabled={busy || saving}>
        <div className="fish-fit-row" role="group" aria-label="얼굴 편집 항목">
          {sections.map(name => <button type="button" key={name} className="btn btn-sm" aria-pressed={section === name}
            onClick={() => { setSection(name); setClose(true); rotate(0) }}>{name}</button>)}
        </div>
        {section === '기본' && <>
          <strong>얼굴과 체형</strong>
          <div className="fish-fit-row">
            {ids.map(id => <button type="button" key={id} className="btn btn-sm" aria-pressed={value === encodeFace(preset(id))}
              onClick={() => { setFace(preset(id)); setClose(true) }}>{id}형</button>)}
            <button type="button" className="btn btn-sm" onClick={() => setFace(randomFace(face))}>무작위</button>
          </div>
          {picks('body', '체형만 변경')}
        </>}
        {section === '얼굴형' && <>{picks('shape', '얼굴형')}{picks('skin', '피부색')}</>}
        {section === '눈' && <>
          {picks('eyes', '눈 모양')}
          <div className="fish-fit-row" role="group" aria-label="눈동자 색">
            {irisPalette.map((rgb, i) => <button type="button" className="fish-fit-swatch" key={rgb} style={{ backgroundColor: hex(rgb) }}
              aria-label={irisNames[i]} aria-pressed={face.irisColor === rgb} onClick={() => setFace({ ...face, irisColor: rgb })} />)}
            <input type="color" aria-label="눈동자 색 직접 선택" value={hex(face.irisColor)}
              onChange={e => setFace({ ...face, irisColor: parseInt(e.target.value.slice(1), 16) })} />
          </div>
          {adjust('eyeSize', 'eyeGap', 'eyeY', 'eyeTilt')}
        </>}
        {section === '눈썹' && <>{picks('brows', '눈썹 모양')}{adjust('browY', 'browTilt')}</>}
        {section === '코' && <>{picks('nose', '코 모양')}{adjust('noseSize', 'noseY')}</>}
        {section === '입' && <>{picks('mouth', '입 모양')}{adjust('mouthSize', 'mouthY', 'smile')}</>}
        {section === '꾸미기' && <div className="fish-fit-row">
          {(Object.keys(extras) as (keyof typeof extras)[]).map(key => <button type="button" key={key} className="btn btn-sm"
            aria-pressed={face[key]} onClick={() => setFace({ ...face, [key]: !face[key] })}>{extras[key]}</button>)}
        </div>}
        <details>
          <summary>기존 얼굴 불러오기</summary>
          <div className="fish-fit-row">
            <input className="input" type="text" aria-label="얼굴 링크 또는 코드" placeholder="편집기 링크 또는 얼굴 코드" value={link} onChange={e => setLink(e.target.value)} />
            <button type="button" className="btn btn-sm" onClick={load}>불러오기</button>
          </div>
          <small>머리 모양과 색은 옷장 선택을 따라가요.</small>
        </details>
        {error && <span role="alert">{error}</span>}
        <div className="fish-fit-row">
          <button type="button" className="btn btn-primary" onClick={() => void save()}>{saving ? '저장 중…' : sample ? '얼굴 적용' : '얼굴 저장'}</button>
          <button type="button" className="btn btn-sm" onClick={() => { setFace(initial); setError('') }}>되돌리기</button>
          <button type="button" className="btn btn-sm" onClick={onCancel}>취소</button>
        </div>
      </fieldset>
    </div>
  )
}
