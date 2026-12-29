import { useRef, useState, type RefObject } from 'react'
import { loadGraphicsQuality, saveGraphicsQuality, type GraphicsQuality } from './prefs.ts'
import type { Scene3D } from './render/scene.ts'

// 맵을 불러오는 동안 바뀐 값도 새 장면에 전달한다. 화질을 바꿔도 레이스는 재시작하지 않는다.
export function useGraphics(scene?: RefObject<Scene3D | null>) {
  const [value, setValue] = useState(loadGraphicsQuality)
  const qualityRef = useRef(value)
  function onChange(quality: GraphicsQuality) {
    qualityRef.current = quality
    setValue(quality)
    saveGraphicsQuality(quality)
    scene?.current?.setGraphicsQuality(quality)
  }
  return { value, qualityRef, onChange }
}

export function GraphicsPicker({ value, onChange }: { value: GraphicsQuality; onChange(quality: GraphicsQuality): void }) {
  return (
    <div className="dr-quality" role="group" aria-label="그래픽 품질"
      onKeyDown={(e) => { if (e.code === 'Enter' || e.code === 'Space') e.stopPropagation() }}>
      <span>그래픽 품질</span>
      {(['high', 'low'] as const).map((level) => (
        <button key={level} type="button" className="btn btn-sm" aria-pressed={value === level}
          onClick={(e) => {
            if (e.detail > 0) e.currentTarget.blur()
            if (level !== value) onChange(level)
          }}>
          {level === 'high' ? '높음' : '낮음'}
        </button>
      ))}
    </div>
  )
}
