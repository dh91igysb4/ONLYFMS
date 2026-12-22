import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {buildCampus} from './src/games/campus-3d/render/campusScene.ts'
import {makePost,fitCampusDepth} from './src/games/campus-3d/render/look.ts'
import {heightAt} from './src/games/campus-3d/render/data.ts'
const host=document.querySelector('main'), select=document.querySelector('select')
T.DefaultLoadingManager.setURLModifier(u=>files[u]||u)
const old=window.fetch.bind(window)
window.fetch=(url,o)=>old(files[url]||url,o)
import photos from './scripts/rotate-art/campus-photos.json'
const poses={
...Object.fromEntries(Object.entries(photos).map(([number,p])=>[
 'p'+number,[number+' · '+p.title,...p.eye,...p.target,p.verticalFov,p.roll]
])),
landing:['학습관 앞에서 본 식당',635,2.45,518.6,535,7.95,533.1,77.3876665146],
map:['캠퍼스 전경',736,893,1684,676,4,607,52],
main:['본관',543,8,745,649,6,642,59],
hall:['본관 정면',667,58,851,704,6,643,48],
west:['본관 서쪽',541,8,616,591,4,621,85],
drive:['본관 동쪽 진입로',886,8,850,885,-17,652,53],
pond:['생태연못',379,-12.8,800,368,-22,767,43],
track:['육상 트랙',824,10,209,804,1.5,214,46],
south:['운동장에서 본 본관',987,8,217,922,15,481,46],
north:['우정2관',1047,8,234,978,47,153,68],
dorm:['우정1관',997,8,220,800,27,250,47],
bridge:['기숙사 연결 통로',829,8,175,773,19,172,54],
study:['학습관',748,8,459,687,20,450,63],
stairs:['아름관 오르는 길',713,8,462,707,28,323,58],
arcade:['학습관 옆길',701,8,482,696,11,431,62],
dining:['식당',565,8,582,543,0,530,66],
field:['운동장',960,8,194,784,22,462,47],
library:['학술정보관',566,8,566,512,-2,616,64],
gym:['창조관',1101,8,335,1151,15,250,55],
sport:['창조관 현관',1048,8,236,1094,13,176,60],
net:['그린클럽',1168,8,300,1256,7,218,52],
gate:['정문',790,-57,1197,734,-52,1084,51],
gatefront:['미래과학교육원',776,-63,1212,736,-34,1044,47],
center:['과학영재연구센터',459,-46,1190,243,-14,963,48],
court:['아름관 앞뜰',732,8,368,691,41,215,51],
cage:['그린클럽 그물과 코트',1226,8,220,1258,10,114,66],
range:['골프 연습장',1231,8,180,1269,-5,208,57],
top:['위에서 본 배치',672,1490,562,672,-5,560,45],
rear:['북쪽에서 본 캠퍼스',606,544,-540,741,12,436,48],
side:['서쪽에서 본 캠퍼스',-512,496,650,708,22,578,42],
right:['동쪽에서 본 캠퍼스',2001,536,650,720,27,528,44],
diag:['사선 전경',1490,777,1515,687,3,562,51],
}
const game=await buildCampus(host,{base:'assets',detailed:true,onProgress:(i,t)=>document.querySelector('aside').textContent='모델을 불러오고 있습니다  '+i+' / '+t})
const {renderer:r,scene:s,terrain:t,m}=game
r.setPixelRatio(1)
r.shadowMap.autoUpdate=false; r.shadowMap.needsUpdate=true
const c=new T.PerspectiveCamera(50,1,.1,3000),controls=new OrbitControls(c,r.domElement)
const clayMat=new T.MeshStandardMaterial({color:0xbcb5ac,side:T.DoubleSide,roughness:.91})
const post=makePost(r,s,c,game.coarse), depth=fitCampusDepth(s,c)
const preset=()=>/^p[0-9]{3}$/.test(select.value)||select.value==='landing'
let roll=0
function frame(){
 c.zoom=preset()?1:Math.min(1,c.aspect/(['map','top','rear','side','right','diag'].includes(select.value)?1.42:.8))
 c.updateProjectionMatrix()
}
function resize(){
 const fixed=preset(),portrait=photos[select.value.slice(1)]?.aspect==='3:4'
 const [u,v]=portrait?[3,4]:[4,3]
 const scale=Math.max(1,Math.floor(Math.min(innerWidth/u,(innerHeight-78)/v)))
 const w=fixed?scale*u:innerWidth,h=fixed?scale*v:innerHeight
 host.classList.toggle('fixed',fixed)
 r.setSize(w,h);post.setSize(w,h);c.aspect=w/h;frame()
}
const unrolled=new T.Quaternion()
function draw(){
 unrolled.copy(c.quaternion)
 try { c.rotateZ(roll); c.updateMatrixWorld();depth();post.render() }
 finally { c.quaternion.copy(unrolled); c.updateMatrixWorld() }
}
let oldClay=false
function pose(key,clay=false){
 const [label,x,y,z,a,b,d,f,rotation=0]=typeof key==='string'?poses[key]:key
 if(clay!==oldClay){
   s.traverse(o=>{if(!o.isMesh||o.material?.isShaderMaterial||o.material?.name==='Site net'||o.material?.alphaTest||o.isInstancedMesh)return
     if(clay){o.baseMat=o.material;o.material=clayMat}else if(o.baseMat)o.material=o.baseMat})
   oldClay=clay;r.shadowMap.needsUpdate=true;draw();return
 }
 roll=T.MathUtils.degToRad(rotation)
 if(s.fog)s.fog.near=key==='p022'||key==='p023'?1200:300
 c.position.set(x,y===8?heightAt(t,x,z)+7.45:y,z).multiplyScalar(m)
 c.fov=f;frame();controls.target.set(a,b,d).multiplyScalar(m);controls.update()
 draw()
}
Object.assign(window,{game,pose,poses,c,draw})
for(const [k,v] of Object.entries(poses))select.add(new Option(v[0],k))
function openHash(){
 const requested=window.location.hash.slice(1)
 select.value=Object.hasOwn(poses,requested)?requested:'p002'
 resize()
 pose(select.value,oldClay)
}
window.addEventListener('hashchange',openHash)
{openHash(); controls.addEventListener('change',draw); window.addEventListener('resize',()=>{resize();draw()})
document.querySelector('#reset').onclick=()=>pose(select.value,oldClay)
select.onchange=()=>{
 resize();pose(select.value,oldClay)
 try {window.history.replaceState(null,'','#'+select.value)}catch{}
}
document.querySelector('button').onclick=e=>{pose(select.value,!oldClay);e.target.textContent=oldClay?'재질 보기':'조형 보기'}
document.querySelector('nav').style.display='flex'}
document.querySelector('aside').remove();window.ready=true
