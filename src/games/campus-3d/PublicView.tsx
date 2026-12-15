// 로그인 없는 공개 화면(/view/campus-3d). 서버 요청 없이 public/campus3d/ 자료만 읽는다.
// 드론 겹치기는 드론 영상 화면이 있어야 뜻이 있어 빼고 둘러보기·걷기·드론 비행만 둔다.
import { CampusView } from './Campus.tsx'

export function PublicView() {
  return <CampusView modes={['orbit', 'walk', 'fly']} />
}
