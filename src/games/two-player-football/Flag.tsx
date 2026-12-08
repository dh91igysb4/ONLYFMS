/**
 * 팀 고르기·머리글 국기. 그림은 public/tpf/flags/<팀 id>.svg(flag-icons 7.6.0, MIT, 같은 폴더 README).
 * 화면 전용이고 판정과 무관하다.
 */
import { isTeamId } from './teams.ts'

export const flagSrc = (id: string) => `/tpf/flags/${id}.svg`

export function Flag({ id, className }: { id: string; className?: string }) {
  if (!isTeamId(id)) return null
  return <img className={className} src={flagSrc(id)} alt="" aria-hidden="true" data-flag={id} draggable={false} />
}
