// Vite development only. Normal published client APIs, no account data in files or URLs.
import {supabase} from '../../src/lib/supabase.ts'
import {world,worldPlayers,worldVisit} from '../../src/lib/api.ts'
import {joinWorldRoom} from '../../src/platform/world/room.ts'
import {AREAS,DEFAULT_AREAS,SPECIES} from '../../src/games/fishing/data.ts'
import {forestMap,choppedToday} from '../../src/games/fishing/chop.ts'
import {kstDayOf} from '../../src/games/fishing/stats.ts'
import {enter,mineView} from '../../src/games/fishing/mine/actions.ts'
import {newMine} from '../../src/games/fishing/mine/state.ts'
import {liftFloors,pickNeeded} from '../../src/games/fishing/mine/data.ts'
import {seasonDexNow,SEASON_DEX} from '../../src/games/fishing/seasonDex.ts'
import {conditionsAt} from '../../src/games/fishing/clock.ts'
import {mapFor} from '../../src/games/fishing/maps/index.ts'
import {galleryScene} from '../../src/games/fishing/scene.ts'
import {farmScene} from '../../src/games/fishing/farmArt.ts'
import {facilityScene} from '../../src/games/fishing/facility.ts'
import {createLiveRenderer} from '../live-render.mjs'

const log=text=>{
  const li=document.createElement('li')
  li.textContent=text
  document.querySelector('ul').append(li)
}
const load=()=>world({game:'fishing',action:'load'})
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const profile=v=>JSON.stringify([v.areas,v.dex,v.seasonDex,v.gold,v.bag,v.outfit,v.faceCode,v.isle,v.farm,v.mine?.deepest,v.gallery?.projects])
const state=(id,fish)=>({id,handle:'QA',x:fish?122:115,y:88,facing:'left',moving:!fish,act:fish?'fish':'walk',outfit:'{}'})

// Two independent Realtime connections. A synthetic peer never joins a public game room.
function relay(){
  const topic=location.hash.slice(1)
  if(parent===window||!/^qa-[a-f0-9-]{36}$/.test(topic))return
  const id=crypto.randomUUID(),room=joinWorldRoom(topic,'test',id)
  let fishing=false
  const tick=setInterval(()=>{
    const now=Date.now()
    room.tick(now,state(id,fishing))
    const peer=room.peers(now)[0]
    if(peer?.act==='fish')fishing=true
    if(peer)parent.postMessage({topic,act:peer.act},location.origin)
  },100)
  function stop(){clearInterval(tick);room.leave()}
  addEventListener('pagehide',stop)
  addEventListener('message',e=>{
    if(e.origin===location.origin&&e.source===parent&&e.data===topic)stop()
  })
}
async function realtime(id){
  const topic='qa-'+crypto.randomUUID(),room=joinWorldRoom(topic,'test',id)
  const frame=document.createElement('iframe')
  frame.hidden=true
  frame.src='#'+topic
  let received
  const listen=e=>{
    if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.topic===topic)received=e.data.act
  }
  addEventListener('message',listen)
  document.body.append(frame)
  try{
    for(const phase of ['walk','fish','leave']){
      if(phase==='leave')frame.contentWindow.postMessage(topic,location.origin)
      const until=Date.now()+16000
      for(;;){
        const now=Date.now()
        if(now>until)return log('실시간 확인 지연 · '+phase)
        const peers=room.peers(now)
        if(phase==='leave'){
          if(room.count()===1&&!peers.length)break
        }else{
          room.tick(now,state(id,phase==='fish'))
          if(room.count()===2&&peers.length===1&&received===phase&&peers[0].act===phase&&
            peers[0].moving===(phase==='walk')&&Math.abs(peers[0].x-state(id,phase==='fish').x)<.1)break
        }
        await delay(100)
      }
      log('실시간 통과 · '+({walk:'2인 접속과 양방향 이동',fish:'낚시 상태와 좌표 변경',leave:'퇴장과 잔상 제거'})[phase])
    }
  }finally{
    removeEventListener('message',listen)
    room.leave()
    frame.remove()
  }
}

async function checkMaps({view:v,server_now:now},id){
  const source=document.createElement('canvas'),renderer=createLiveRenderer(source)
  const opened=new Set([...DEFAULT_AREAS,...v.areas,'hall',...(v.gallery?['hall2']:[]),
    ...(v.isle?['isle']:[]),...(v.isle?.house?['home']:[]),...(v.farm?['farm']:[]),...(v.mine?['mine']:[])])
  // An online entry spends energy and replaces the active floor. Rehearse
  // the same rule in memory using just the server's progress and tools.
  let floor=v.mine?.here
  if(v.mine&&!floor&&v.isle){
    const {deepest,energy}=v.mine
    const target=liftFloors(deepest).filter(n=>pickNeeded(n)<=v.isle.tools.pick).at(-1)
    const copy={...newMine(now),deepest,energy:{v:energy,at:now}}
    const result=enter(copy,structuredClone(v.isle),target,Math.random,now)
    if(result.mine){
      floor=mineView(result.mine,now).here
      log('폐광 '+floor.floor+'층 · 계정 진행도 복사본에서만 입장')
    }
  }
  function draw(area,title,visit){
    const owner=visit??v
    const shape=owner.isle&&{...owner.isle,farmDock:!visit&&!!v.farm}
    const map=area==='forest'?forestMap(kstDayOf(now),choppedToday(v.isle,now)):mapFor(area,shape,floor)
    if(!map)throw Error('map')
    const s={map,opened,player:{...map.spawn,walkMs:0,moving:false},phase:'idle',held:'rod',
      tMs:1800,rot:{deg:0},outfit:v.outfit,faceCode:v.faceCode,cond:conditionsAt(now),mineOpen:!!v.mine}
    if(area==='mine')s.floor=floor.floor
    if(area==='mine'||(area==='forest'&&v.isle))s.readyNodes=map.nodes
    if(area==='isle'){
      s.layout=shape.layout
      s.island={deco:shape.deco,cleared:shape.cleared}
      s.facilities=facilityScene(shape.layout,visit?visit.facilities??[]:v.gallery?.projects??[])
      if(visit&&map.docks.some(d=>d.target==='farm'))throw Error('guest dock')
    }
    if(area==='farm')s.farm=farmScene(v.farm,now)
    if(area==='hall2')s.gallery=galleryScene(v.gallery)
    const tile=document.createElement('figure'),label=document.createElement('figcaption'),img=document.createElement('canvas')
    img.width=560;img.height=340
    renderer.render(s,{w:img.width,h:img.height},{span:14,pitch:.82,connect:false})
    const ctx=img.getContext('2d')
    ctx.drawImage(source,0,0,img.width,img.height)
    const rgba=ctx.getImageData(0,0,img.width,img.height).data
    const pixels=new Uint32Array(rgba.buffer)
    if(!pixels.some(pixel=>pixel!==pixels[0]))throw Error('empty frame')
    label.textContent=title
    tile.append(img,label)
    document.querySelector('section').append(tile)
  }
  try{
    const areas=AREAS.filter(a=>opened.has(a.id)&&(a.id!=='mine'||floor))
    let done=0
    for(const a of areas){
      try{draw(a.id,a.name);done++}catch{log('렌더링 실패 · '+a.name)}
      await delay(30)
    }
    log('계정 진행도 렌더링 '+done+'/'+areas.length+(v.mine&&!floor?' · 폐광 미검증':''))
    const player=(await worldPlayers('fishing','isle')).find(p=>p.id!==id)
    if(!player)return log('방문할 공개 섬 없음')
    const {owner,view}=await worldVisit('fishing',player.id)
    if(owner.id!==player.id||!view.isle||['gold','bag','farm','dex','mine'].some(k=>k in view))return log('공개 섬 응답 확인 필요')
    draw('isle','방문한 섬',view)
    log('공개 섬 방문 통과 · 방문자용 부두와 비공개 항목 확인')
  }finally{renderer.dispose()}
}
async function run(){
  const {data:{user}}=await supabase.auth.getUser()
  if(!user)return log('로컬 게임에서 먼저 로그인해 주세요.')
  const first=await load()
  log('저장 불러오기 통과')
  const known=new Set(SPECIES.map(s=>s.id))
  log('로컬 목록에 없는 계정 도감 어종 '+Object.keys(first.view.dex).filter(k=>!known.has(k)).length+'종')
  const cur=seasonDexNow(first.view.seasonDex,first.server_now)
  const caught=new Set(cur.caught)
  log(first.view.seasonDex && caught.size===cur.caught.length &&
    cur.caught.every(id=>known.has(id)&&SEASON_DEX[cur.season].includes(id))
    ? '계절 도감 응답 통과 · '+caught.size+'/'+SEASON_DEX[cur.season].length+'종'
    : '계절 도감 응답 확인 필요')
  try{await checkMaps(first,user.id)}catch{log('지도 또는 방문 응답 확인 필요')}
  try{await realtime(user.id)}catch{log('실시간 연결 확인 필요')}
  log(profile(first.view)===profile((await load()).view)?'재조회 통과 · 진행도 유지':'재조회 전후 값 변동 확인 필요')
}
export function start(){
  if(location.hash)return relay()
  const button=document.querySelector('button')
  button.disabled=false
  button.onclick=async()=>{
    button.disabled=true
    document.querySelector('ul').replaceChildren()
    document.querySelector('section').replaceChildren()
    try{await run()}catch{log('계정 또는 저장 조회 실패')}
    finally{button.disabled=false}
  }
}
