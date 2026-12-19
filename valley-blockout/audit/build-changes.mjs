// Run with node valley-blockout/audit/build-changes.mjs
import {build} from 'esbuild'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
const cwd=import.meta.dirname
const dir=resolve(cwd,'../proof/remaster')
const rev=execFileSync('git',['rev-parse','--short','HEAD'],{cwd,encoding:'utf8'}).trim()
const bundle=await build({absWorkingDir:cwd,entryPoints:['change-view.mjs'],bundle:true,minify:true,write:false,legalComments:'none'})
mkdirSync(dir,{recursive:true})
writeFileSync(resolve(dir,'world-changes.html'),`<!doctype html><html lang="ko">
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>펨타듀 밸리 · 달라지는 지도</title>
<style>
*{box-sizing:border-box}body{font:16px/1.65 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",system-ui,sans-serif;margin:0;background:#f4f2e9;color:#173936;word-break:keep-all}
main{max-width:1240px;padding:26px 4vw 48px;margin:auto}header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:22px}
.brand{letter-spacing:.08em;font-size:13px;font-weight:750;color:#347460}h1,h2,p,figure{margin:0}h1{font-size:clamp(25px,3vw,34px);line-height:1.35;letter-spacing:-.055em}
a,button,select{color:inherit;cursor:pointer;font:inherit}button,select{border:1px solid #bdcfc5;border-radius:10px;background:#fffef9;padding:9px 13px}button{min-width:44px}
nav{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-bottom:18px}nav button{border-radius:28px;font-size:15px;padding:8px 16px}
button[aria-pressed=true]{background:#175849;border-color:#175849;color:white}button:hover,select:hover{border-color:#175849}
.tools{display:flex;align-items:center;gap:6px;min-width:0}select{max-width:320px;min-width:0;flex:1}
article{background:#fffef9;border:1px solid #d9e0d5;padding:clamp(16px,2.4vw,30px);border-radius:20px}
h2{font-size:clamp(20px,2.2vw,26px);letter-spacing:-.035em}.meta{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap}
small,footer{font-size:14px;color:#57706a}strong{color:#a45125}section{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:14px 0 18px}
figure{min-width:0}canvas{width:100%;display:block;border-radius:10px;image-rendering:pixelated;background:#25433f}
figcaption{display:flex;justify-content:space-between;font-size:15px;gap:6px;flex-wrap:wrap;margin-bottom:7px;align-items:baseline}
p{max-width:85ch}.status{margin-top:14px;padding:12px 16px;background:#edf4ea;border-radius:10px;max-width:none}.status b{color:#176551;margin-right:12px}
footer{margin-top:16px}footer p{max-width:none;margin-bottom:5px}a{font-weight:600;color:#286754;text-underline-offset:4px}
@media(max-width:730px){main{padding:18px 15px}header{gap:14px;margin-bottom:13px}.tools{width:100%}select{max-width:none}nav{gap:5px;margin-bottom:13px}nav button{font-size:14px;padding:8px 10px}section{grid-template-columns:1fr;gap:10px}figcaption{font-size:14px}p{font-size:15px}footer p{font-size:13px}}
@media print{header .tools,nav,footer a{display:none}article{break-inside:avoid}}
</style>
<main>
<header><div><div class="brand">펨타듀 밸리　/　원작 16개 지역</div><h1>진행에 따라 달라지는 지도</h1></div>
<div class="tools"><button id="prev" aria-label="이전 비교">←</button><select id="which" aria-label="비교 장면"></select><button id="next" aria-label="다음 비교">→</button></div></header>
<nav aria-label="변화 유형"></nav>
<p style="margin-bottom:14px"><a id="live" href="live.html">이 장면을 3D로 보기 ↗</a></p>
<div id="content" aria-live="polite"></div>
<footer><p>원작의 지도와 그리기 함수에 예시 상태를 넣은 화면입니다. 실제 계정이나 저장 데이터는 사용하지 않았습니다.</p>
<p>칸 수는 화면 밖까지 포함한 해당 지역 전체의 통행 가능 칸입니다. 출발점과의 연결 여부는 따로 계산하지 않았습니다. 각 비교에서 관련 없는 지역은 개방했습니다.</p>
<p>로컬 원작 ${rev}　·　<a id="all" href="#all">모든 비교 펼치기</a></p></footer>
</main><script>${bundle.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></html>`)
