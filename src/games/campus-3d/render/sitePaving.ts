import type { Texture } from 'three'

// ground.jpg와 같은 복셀 좌표. 바닥과 함께 휘도록 별도 평면 없이 지도에 합성한다.
export function sitePaving(texture: Texture) {
  const image = texture.image as HTMLImageElement
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  if (!context) return
  const ctx = context
  ctx.drawImage(image,0,0)
  ctx.scale(canvas.width/1344,canvas.height/1120)
  function path(points:number[][],color:string,width:number) {
    ctx.beginPath()
    for (const [x,z] of points) ctx.lineTo(x,z)
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.stroke()
  }
  function paving(x:number,z:number,w:number,h:number,size:number,colors:string[]) {
    for(let i=0;i<w;i+=size) for(let j=0;j<h;j+=size) {
      ctx.fillStyle=colors[((i+j)/size)%colors.length]
      ctx.fillRect(x+i,z+j,Math.min(size,w-i),Math.min(size,h-j))
    }
  }
  // 드론 23초와 021·022: 위는 벽돌, 계단 앞은 화강석, 아래는 두 색 바둑판.
  paving(696,334,15,32,3,['#9f7166','#9d6b5d'])
  paving(691,364,51,34,3,['#976759','#9f6e60'])
  paving(742,371,35,7,3,['#a87b68','#9f7366'])
  paving(741,386,12,50,3,['#a8a295','#b7b0a4'])
  paving(760,437,21,51,5,['#aea798','#b1ab9c'])
  paving(690,398,46,12,4,['#d4cfc2','#cbc6b9'])
  paving(690,438,36,52,6,['#c7c4bb','#989892'])
  paving(738,438,42,48,6,['#c8c2b8','#c1bbb3'])
  paving(740,338,18,32,3,['#a57968','#af806d'])

  // 중정 화단 주변 석재와 앞마당으로 이어지는 아치 아래 포장.
  paving(826,666,104,28,4,['#b8b2a5','#bdb7ac'])
  for(const x of [843,878,914])path([[x-9,694],[x-9,666],[x+9,666],[x+9,694]],'#958e81',.55)
  paving(708,337,27,27,3,['#9f7062','#a17365'])
  paving(706,339,6,22,3,['#bcb5a7','#c3bdaf'])
  paving(694,546,36,14,3,['#a9a8a1','#b0afa8'])
  paving(720,538,96,8,20,['#686a6b'])
  paving(730,546,86,12,12,['#686a6b'])
  path([[720,539],[802,539]],'#edebe1',.65)
  // 본관~학술정보관의 흰 테두리 적색 보행 띠(012·015).
  const strip=[[539,665],[559,665],[559,702],[580,702],[580,669],[658,669],[658,654]]
  ctx.lineJoin='miter'
  for(const [width,color] of [[8,'#f4efe5'],[6.8,'#ad5545']] as const) {
    path(strip,color,width)
    path([[580,683],[580,709]],color,width)
    path([[658,669],[658,710]],color,width)
  }
  // 원통 북쪽 배수로와 둥근 차로 경계
  for(const [z,color,width] of [[537.7,'#383934',1.1],[539,'#ede9df',.6]] as const) path([[720,z],[800,z]],color,width)
  ctx.beginPath()
  ctx.arc(756,567.7,22,Math.PI,2*Math.PI)
  ctx.strokeStyle='#efede4'
  ctx.lineWidth=.65
  ctx.stroke()
  // 운동장 둥근 잔디 모서리와 배수로(드론 33초·지상 005). 경기선 안쪽은 그대로 둔다.
  paving(980,224,24,254,6,['#7e8558','#818959'])
  paving(980,220,11,263,3,['#b3aba0','#aaa69e'])
  ctx.beginPath()
  ctx.rect(814,190,164,292)
  ctx.roundRect(816,192,160,288,13)
  ctx.fillStyle='#d6cbb4'
  ctx.fill('evenodd')
  ctx.beginPath()
  ctx.roundRect(812,188,168,296,15)
  ctx.lineWidth=.9
  ctx.strokeStyle='#686a61'
  ctx.stroke()
  // 진입로 양쪽 연석과 중앙선(드론 63초). 기존 횡단보도와 정지선 앞에서 끊는다.
  const center=[[872,978],[872,1090]]
  paving(852,978,40,112,40,['#646668'])
  paving(891,976,6,114,3,['#b5afa2','#b8b2a5'])
  for(const x of [855,889]) path([[x,978],[x,1090]],'#bbb7ab',1.2)
  for(const dx of [-15,15]) path(center.map(([x,z])=>[x+dx,z]),'#ece9df',.8)
  path(center,'#d4ad57',.65)
  paving(742,844,38,40,4,['#aaa599','#b1aca0'])
  paving(338,784,42,156,6,['#d0c9b9','#c7c1b3'])
  paving(316,884,22,54,3,['#c4c0b5','#c9c6bb'])
  for(const z of [884,938])path([[316,z],[338,z]],'#847e71',.55)
  paving(340,1072,6,22,3,['#b3b0ab','#bbb7b0'])
  // 드론 22~46초의 자치관·식당 사이 관리로, 본관 동쪽 및 운동장 가장자리
  paving(498,371,110,20,20,['#616163'])
  path([[498,372],[604,372]],'#bdb9ab',.7)
  path([[498,390],[604,390]],'#cbc8bc',.65)
  for(let x=518;x<595;x+=12)path([[x,373],[x,383]],'#d8d4ca',.49)
  paving(692,548,39,10,3,['#b0afa9','#aca9a2'])
  path([[693,547],[731,547]],'#575952',.8)
  for(const x of [793,811,980])path([[x,223],[x,475]],'#7f7c70',.56)
  path([[986,218],[985,476],[978,488],[813,488]],'#b5a988',.95)
  // 후문 계단 상부의 화강석 계단참과 체크무늬 포장
  paving(692,485,30,5,3,['#bcb8ad','#bbb6aa'])
  path([[692,488],[720,488]],'#66665f',.55)
  texture.image=canvas
  texture.needsUpdate=true
}
