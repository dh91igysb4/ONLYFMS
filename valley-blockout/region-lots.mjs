import {footbridges,deckAt,stream} from './watershed.mjs'
import {ALL_AREAS_OPEN,isWalkable,TILE} from '../src/games/fishing/map.ts'
import {footprintAt,shoreField} from '../src/games/fishing/shore.ts'

// The original walk mask leaves part of many tree and rock tiles open.
// Place the trunk or post at the centre of the actual blocked pixels.
export function liveAnchor(world,a){
  const {map,dyn}=world.live
  const field=shoreField(map,dyn?.tide??'high')
  const left=footprintAt(field,a.x,a.z)
  if(!left)return [a.x+a.w/2,a.z+a.d/2]
  const right=a.w===1?left:footprintAt(field,a.x+a.w-1,a.z)??left
  const centerZ=(left.ty+left.h/2+right.ty+right.h/2)/2
  return [a.x+(a.w-1)/2+(left.tx+right.tx+right.w)/(2*TILE),a.z+centerZ/TILE]
}
// Scenery in the walk-through only. Each solid base occupies a real lot;
// a decorative shelter is not an extra door or a gameplay facility.
const lots={
  river:[['mill',11,11,5,3],['oak',9,24,2,2],['blossom',34,6],['blossom',37,8],
    ['blossom',19,21],['bench',21,21,2],['fence',22,28,2],['fence',26,29,2],
    ['lamp',30,17],['lamp',33,11],['sign',23,8],['broadleaf',27,3],['bench',9,9,2]],
  forest:[['timber',30,21,4,2],['stump',28,22],['logs',34,21,2],['sign',36,9],['bench',21,11,2],['lamp',34,6]],
  lake:[['camp',9,19,4,2],['logs',10,23,2],['stump',13,22],['oak',18,26,2,2],
    ['blossom',32,23],['blossom',35,23],['bench',34,22,2],['sign',26,33],['lamp',31,35],['lamp',18,41]],
  summit:[['lodge',20,28,5,3],['logs',18,31,2],['lamp',25,31],['spring',40,8,3,2],['lantern',44,13],
    ['lantern',39,13],['sign',33,34],['flag',33,38],['flag',37,39],['flag',24,45],['flag',27,46],['flag',37,47]],
  tideflat:[['fishrack',11,7,4,2],['net',16,8,2,1],['sign',22,7],['broadleaf',35,5],
    ['net',30,9,2],['boat',38,11,4,1],['broadleaf',21,4],['broadleaf',30,4]],
  swamp:[['watch',5,9,3,2],['bench',24,28,2],['sign',41,10],['lamp',22,25]],
  island:[['shade',23,12,4,2],['palm',20,12],['palm',30,14],['palm',32,13],['palm',14,14],
    ['palm',35,23],['palm',26,26],['palm',10,16],['palm',12,12],['palm',16,10],['palm',19,9],
    ['palm',37,12],['palm',40,14],['palm',14,19],['palm',19,22],['palm',18,23],['palm',31,25],['sign',29,10]],
  farm:[['blossom',5,5],['broadleaf',8,4],['blossom',14,4],['broadleaf',19,5],['blossom',22,5],
    ['broadleaf',27,4],['broadleaf',32,5],['blossom',34,6],['broadleaf',4,16],['blossom',4,21],
    ['broadleaf',35,18],['fence',5,21,2],['fence',7,21,2],['fence',15,21,2],['fence',17,21,2],
    ['well',18,12,2,2],['sign',19,23],['lamp',21,21],['lamp',21,10],['fence',8,10,2],['fence',13,10,2]],
  crescent:[['blossom',18,20],['blossom',17,22],['broadleaf',13,22],['broadleaf',29,23],['broadleaf',32,24],
    ['fence',18,23,2],['fence',23,23,2],['well',26,21,2,2],['bench',29,25,2],['lamp',22,22],['lamp',23,28]],
  twin:[['blossom',17,17],['broadleaf',26,14],['broadleaf',28,16],['blossom',25,18],
    ['blossom',28,21],['well',23,21,2,2],['fence',17,19,2],['fence',22,19,2],['lamp',21,18],['lamp',23,28],
    ['broadleaf',17,25],['broadleaf',29,24],['bench',25,25,2]]
}
const labels={fishrack:'해안 덕장',net:'통발과 바구니',boat:'모래 위 나룻배',mill:'강변 물레방아',lodge:'눈길 대피소',camp:'호숫가 야영지',watch:'늪지 관찰대',shade:'야자 그늘막',timber:'벌목 쉼터',
  stump:'장작 패는 그루터기',flag:'설산 이정표',lamp:'가로등',well:'돌우물',logs:'장작더미',sign:'갈림길 팻말',
  spring:'온천 물받이',lantern:'석등',broadleaf:'활엽수',blossom:'꽃나무',oak:'느티나무',fence:'울타리',bench:'벤치'}

// The tour can close an open patch of ground to build a new lot. In the
// live scene, use rock shelves, permanent water beyond casting range and
// existing non-harvest tree footprints. Keep original doors and routes.
const sites={
  river:[['mill',18,0,3,2],['oak',9,27],['blossom',35,7],['blossom',35,9],['blossom',17,23],
    ['bench',14,29,2],['fence',36,26,2],['lamp',28,23],['lamp',39,11],['sign',21,10],['broadleaf',27,6],['bench',14,2,2]],
  forest:[['timber',27,33,5,3],['stump',29,20],['logs',41,22,2],['sign',36,10],['bench',13,5,2],['lamp',32,6]],
  lake:[['camp',17,36,4,2],['stump',15,27],['oak',17,29],['blossom',32,27],['blossom',39,25],
    ['bench',27,31,2],['sign',29,35],['lamp',31,33],['lamp',15,43]],
  summit:[['lodge',20,39,5,2],['spring',46,10,2,4],['logs',17,28,2],['lamp',27,31],
    ['lantern',46,14],['lantern',44,18],['sign',33,33],['flag',34,38],['flag',39,36],['flag',24,46],['flag',30,47],['flag',35,44]],
  swamp:[['watch',11,17,4,4],['bench',24,34,2],['sign',43,7],['lamp',21,34]],
  island:[['shade',2,5,5,4],['sign',21,11]],
  tideflat:[['fishrack',39,31,5,3],['net',37,32,2,2],['net',44,31,2,2],['boat',40,34,4,2],
    ['sign',21,2],['broadleaf',36,2],['broadleaf',15,3],['broadleaf',29,3]]
}
const lowWater={tide:'low',holes:new Set()}
export function liveLots(world){
  const {map}=world.live
  for(const [type,x,z,w=1,d=1] of sites[world.id]??[]){
    const cells=Array.from({length:w*d},(_,i)=>[x+i%w,z+Math.floor(i/w)])
    if(cells.some(([u,v])=>isWalkable(map,u,v,ALL_AREAS_OPEN,lowWater)))continue
    const overlap=a=>a.x<x+w&&a.x+a.w>x&&a.z<z+d&&a.z+a.d>z
    if(world.items.some(a=>overlap(a)&&(a.kind!=='pine'||a.name==='벌목 나무')))continue
    world.items=world.items.filter(a=>!overlap(a))
    for(const [u,v] of cells){
      // Seat the terrace on the natural slope instead of growing a crag
      // through the floor. The original cliff remains impassable.
      const row=world.tiles[v]
      if(row[u]==='ridge')row[u]='lawn'
      if(row[u]==='frost')row[u]='snow'
      if(type==='timber')row[u]='river'
    }
    world.items.push({x,z,w,d,h:1,name:labels[type],kind:'landmark',type,color:0xbb7542,quiet:true,liveSite:true})
  }
}

export function scenicLots(world){
  const {tiles,items,id}=world
  // The new channels cut through formerly dry cells. Follow their banks
  // when walking or routing a click, with crossings at the actual decks.
  if(['river','lake','summit'].includes(id)){
    world.streamBeds=[]
    tiles.forEach((row,z)=>row.forEach((tile,x)=>{
      if(['ice','plank','jetty'].includes(tile))return
      const u=x+.5,v=z+.5
      if(stream(id,u,v)?.dist<.16&&deckAt(id,u,v)===null)world.streamBeds.push([x,z])
    }))
  }
  // The ends stay open. The long edges have railings or stone parapets.
  for(const [name,x,z,w] of footbridges)if(id===name)
    for(let i=x-w/2;i<x+w/2;i++)for(const side of [-.5,.5])world.walls.push('h:'+i+','+(z+side))
  if(id==='river'){
    // Close a tiny unreachable gap in the trees on the west bank.
    const tree=items.find(a=>a.kind==='pine'&&a.x===1&&a.z===21)
    if(tree&&!items.some(a=>a.x===0&&a.z===21))tree.x=0
    const boulder=items.find(a=>a.kind==='rock'&&a.x===8&&a.z===7)
    if(boulder)boulder.z=8
    const bankTree=items.find(a=>a.kind==='pine'&&a.x===27&&a.z===6)
    if(bankTree)bankTree.x=28
    // Narrow millrace under the paddle wheel, joined to the main flow.
    for(const x of [14,15,16])tiles[14][x]='river'
  }
  if(id==='summit'){
    for(const [z,left,right] of [[10,40,42],[11,39,43],[12,39,43],[13,40,43],[14,40,42]]){
      for(let x=left;x<=right;x++)if(tiles[z][x]==='snow')tiles[z][x]='spring'
    }
  }
  if(id==='farm'){
    // Break the straight south beach into two shallow coves with a strip
    // of open sand around the boats and the central path.
    for(const [z,l,r,t] of [[26,9,16,'shore'],[25,10,14,'shore'],[24,12,13,'beach'],
      [25,24,28,'reef'],[26,29,34,'shore'],[27,29,32,'deep'],[28,29,31,'deep'],
      [4,30,33,'beach'],[3,17,20,'shore'],[4,18,19,'beach'],[1,9,12,'shore']]){
      for(let x=l;x<=r;x++)tiles[z][x]=t
    }
  }
  if(id==='tideflat'){
    // Tributaries taper at the wrack line, leaving the crossing dry.
    for(const [z,l,r] of [[21,18,20],[20,20,22],[19,22,23],[18,23,23],
      [17,31,35],[16,34,36],[15,36,36],[24,14,18],[23,13,14],
      [25,7,9],[26,7,10],[27,8,9],[22,36,37],[23,36,39],[24,38,39]]){
      for(let x=l;x<=r;x++)if(tiles[z][x]==='mud')tiles[z][x]='creek'
    }
    for(let x=7;x<=39;x++){
      const edge=11+Math.floor(1.98*Math.cos(.47*x)+.8*Math.sin(x))
      for(let z=10;z<14;z++)if(['mud','beach'].includes(tiles[z][x]))tiles[z][x]=z<edge?'beach':'mud'
    }
  }
  for(const [type,x,z,w=1,d=1] of lots[id]||[]){
    const ok=Array.from({length:w*d},(_,i)=>[x+i%w,z+Math.floor(i/w)]).every(([u,v])=>
      ['lawn','flowers','snow','moss','beach','packed','trail'].includes(tiles[v][u])&&
      !items.some(a=>u>=a.x&&v>=a.z&&u<a.x+a.w&&v<a.z+a.d))
    if(!ok)continue
    if(type==='palm')items.push({x,z,w,d,h:2.77+.73*Math.sin(x*z),kind:type,color:0x57a35c,quiet:true,name:'야자수'})
    else items.push({x,z,w,d,h:1,name:labels[type],kind:'landmark',type,color:0xbb7542,quiet:true})
  }
  return world
}
