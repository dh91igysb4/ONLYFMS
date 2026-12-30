import * as T from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {joinery} from './architecture.mjs'
import {paintedHall} from './hall-paint.mjs'

// Concept D. Local units are map tiles, south is +Z. Bake the small pieces
// into one indexed mesh so the hall moves and casts shadows as a single prop.
const V=(...p)=>new T.Vector3(...p)
const up=V(0,1,0), tau=2*Math.PI
const {sin,cos}=Math
// Share the poles and seams of each small mass of foliage. Recomputing
// normals after a terrain bend now keeps the same soft, continuous surface.
function hull(g){
  const shape=mergeVertices(g.deleteAttribute('uv').deleteAttribute('normal'))
  shape.setAttribute('normal',shape.attributes.position.clone())
  return shape
}
const block=new T.BoxGeometry(),petal=hull(new T.OctahedronGeometry(1))
const bud=hull(new T.IcosahedronGeometry(1)),crown=hull(new T.IcosahedronGeometry(1,1))
export function workshop(){
  const edges=[],paint=[]
  const verts=[],normals=[],colors=[],indices=[]
  const m=new T.Matrix4(),nm=new T.Matrix3(),p=V(),n=V(),tint=new T.Color()
  const woods=new Set([0xad6032,0xca823d,0xe8af65,0x593226,
    0xc57c3c,0xe29348,0xba6632,0xd38a44,0xe99f57,0x764024])
  const metals=new Set([0x293842,0x35435b,0xc48336])
  const windows=new Set([0x427c8b,0x336c78,0x58959a,0x365766,0x55777d,0x6abac6,0x5699ac,0x72adb6,0x498799])
  const frame=new T.Matrix4()
  // Local +Z is always outward, allowing the same joinery on all walls.
  function facade(x,z,yaw){
    frame.makeRotationY(yaw).setPosition(x,0,z)
  }
  function piece(g,color,x,y,z,w=1,h=1,d=1,q=new T.Quaternion(),type=0,shade=null){
    if(g.type==='OctahedronGeometry'&&g.parameters.radius===1&&!g.parameters.detail)g=petal
    if(g.type==='IcosahedronGeometry'&&g.parameters.radius===1&&g.parameters.detail===1)g=crown
    const {position:a,normal:b}=g.attributes,base=verts.length/3
    m.compose(V(x,y,z),q,V(w,h,d)).premultiply(frame)
    const finish=type||(metals.has(color)?7:woods.has(color)?3:windows.has(color)?1:color===0xffdc70?4:color===0xffe4be||color===0xffedca?5:0)
    nm.getNormalMatrix(m)
    tint.setHex(color)
    for(let i=0;i<a.count;i++){
      paint.push(g.userData.bladePaint?.[i]??finish)
      if(g===block){
        const u=(b.getX(i)?d:w)*.5,v=(b.getY(i)?d:h)*.5
        edges.push((2*g.attributes.uv.getX(i)-1)*u,(2*g.attributes.uv.getY(i)-1)*v,u,v)
      }else edges.push(0,0,2,2)
      p.fromBufferAttribute(a,i).applyMatrix4(m)
      n.fromBufferAttribute(b,i).applyNormalMatrix(nm)
      verts.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z)
      const value=shade?shade(i):1
      colors.push(tint.r*value,tint.g*value,tint.b*value)
    }
    if(g.index)for(const j of g.index.array)indices.push(base+j)
    else for(let j=0;j<a.count;j++)indices.push(base+j)
  }
  const box=(c,...args)=>piece(block,c,...args)
  const leaf=(c,...args)=>piece(args[3]<.086?petal:args[3]>.84?crown:bud,c,...args)
  const round=(c,x,y,z,r,h,top=r,segments=24,q)=>piece(new T.CylinderGeometry(top,r,h,segments),c,x,y,z,1,1,1,q)
  function beam(c,a,b,w,d=w){
    const delta=V(...b).sub(V(...a)),mid=V(...a).lerp(V(...b),.5)
    box(c,mid.x,mid.y,mid.z,w,delta.length(),d,new T.Quaternion().setFromUnitVectors(up,delta.normalize()))
  }
  function finish(name='마을회관 D'){
    const g=new T.BufferGeometry()
    for(const [key,list] of [['position',verts],['normal',normals],['color',colors]])g.setAttribute(key,new T.Float32BufferAttribute(list,3))
    g.setAttribute('boxEdges',new T.Float32BufferAttribute(edges,4))
    g.setAttribute('paint',new T.Uint8BufferAttribute(paint,1))
    g.setIndex(indices)
    g.translate(0,0,-.015) // keep projecting details inside the lot
    g.computeBoundingBox()
    const mesh=new T.Mesh(g,paintedHall())
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    return mesh
  }
  return {box,leaf,round,beam,finish,facade,piece}
}

export function makeHall(quality='game',live=false){
  const tools=workshop()
  const {box,leaf,round,beam,finish,facade,piece}=tools
  const {eased,patch,turned,sweep,sash,pull,fishRelief,master,far}=joinery(tools,quality)
  let seed=517
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const pick=arr=>arr[Math.floor(rand()*arr.length)]
  const spin=(axis,angle)=>new T.Quaternion().setFromAxisAngle(axis,angle)
  const wood=0xad6032, oak=0xca823d, light=0xe8af65, dark=0x593226, cream=0xffe4be
  const jade=0x54773c, deep=0x304c35, rim=0x93af56, gold=0xffbf36, stone=0xd7bc92
  const glass=[0x427c8b,0x336c78,0x58959a,0x365766,0x55777d]
  const tiles=[0x829d54,0x769450,0x7c974b,0x849e50,0x708f49,0x8ca35a]
  const brick=[0xc76b45,0xd57f54,0xe4905c,0xe89169,0xc9714d]
  const face=3.76
  // In the playable village the side door is in the first column. Move
  // the projecting stair bay next to the clock, keeping the full shell
  // between the two walkable side streets. The tour retains its west bay.
  const stair=live?10:0,front=live?-1.92:0
  // Plaster walls, brick plinth and stair projection.
  box(cream,6.52,1.87,2.06,12.42,3.74,3.4)
  box(cream,1.195+stair,1.87,4,1.77,3.74,.55)
  box(stone,6.52,.11,2.06,12.46,.22,3.44)
  box(stone,1.195+stair,.11,4,1.8,.22,.59)
  if(far){
    box(brick[1],6.52,.527,3.77,12.42,.604,.042)
    box(brick[1],1.196+stair,.527,4.284,1.77,.604,.042)
  }else for(let j=0;j<4;j++){
    for(let i=0;i<32;i++){
      const x=.52+i*.39+(j%2)*.18
      box(pick(brick),x,.294+j*.154,x>stair+.3&&x<stair+2.09?4.284:3.77,.377,.144,.042)
    }
    for(let i=0;i<(live?8:10);i++)box(pick(brick),.297,.294+j*.154,.56+i*.39,.046,.144,.377)
  }
  for(const x of [.365,2.055,3.32,5.55,7.79,10.03,12.54]){
    box(wood,x+(x<2.1?stair:x===12.54?0:front),1.88,x<2.1?4.29:3.79,.115,3.71,.115)
  }
  function windowBay(x,y,z,w,h,cols=3,rows=3){
    const small=h<.68
    sash(x,y,z-(small?.008:.053),w,h,cols,rows,pick(glass),small)
    if(!far&&!small&&y>2.3&&w>.9){
      for(const sign of [-1,1]){
        const u=x+sign*w*.423
        beam(wood,[u,y-h/2-.169,z-.004],[u,y-h/2-.082,z+.093],.058,.079)
      }
    }
  }
  facade(front,0,0)
  for(const x of [4.43,6.67,8.91]){
    windowBay(x,1.09,face+.065,1.17,.91)
    windowBay(x,2.78,face+.065,1.03,1.18)
  }
  for(const x of [2.68,11.05])windowBay(x,2.73,face+.065,.76,1.26,2)
  // Tall opaque panes with a raised frame on the stair bay.
  facade(stair,0,0)
  windowBay(1.21,2.11,4.3,1.38,2.74,3,4)
  for(const side of [-1,1])box(oak,1.21+side*.738,2.11,4.318,.076,2.901,.086)
  box(wood,1.21,2.11,4.37,1.47,.08,.07)
  facade(front,0,0)
  function door(x,w,count){
    box(dark,x,.86,3.82,w+.19,1.64,.16)
    for(let i=0;i<count;i++){
      const cx=x+(i-(count-1)/2)*w/count,span=w/count
      box(wood,cx,.85,3.914,span-.025,1.52,.085)
      box(oak,cx,.406,3.961,span-.12,.46,.036)
      box(wood,cx,.406,3.983,span-.177,.39,.025)
      windowBay(cx,1.147,3.968,span-.17,.667,2,2)
      pull(cx+(i?-.212:.212),.688,3.999)
      for(const side of [-1,1])box(light,cx+side*(span/2-.069),.414,3.996,.024,.387,.019)
    }
    box(oak,x,1.676,3.91,w+.28,.095,.24)
    eased(stone,x,.063,4.23,w+.25,.125,.72,.033)
    eased(0xead1af,x,.0411,4.68,w+.44,.082,.25,.026)
  }
  door(2.64,.72,1);door(11.2,1.33,2)

  // Continuous upper gallery with diagonal knee braces, rafters and balusters.
  box(dark,7.14,1.878,4.18,10.22,.19,.96)
  box(oak,7.14,1.91,4.67,10.24,.13,.09)
  box(light,7.14,1.974,4.67,10.3,.045,.12)
  const posts=[2.09,3.32,5.55,7.79,10.03,12.09]
  for(const [i,x] of posts.entries()){
    box(wood,x,2.817,4.5,.13,1.74,.15)
    box(oak,x,2.817,4.578,.074,1.74,.021)
    for(const side of [-1,1]){
      if(side<0&&i===0||side>0&&i===posts.length-1)continue
      beam(wood,[x,3.29,4.5],[x+side*.385,3.664,4.5],.084,.104)
    }
    if(!i)continue
    const l=posts[i-1],length=x-l,num=Math.round(length/.15)
    for(let j=1;j<num;j+=far?2:1)box(oak,l+j*length/num,2.214,4.51,.048,.46,.066)
    box(wood,(x+l)/2,2.45,4.52,length,.088,.128)
    box(light,(x+l)/2,2.5,4.52,length,.035,.14)
  }
  // The balcony is supported from below, not hung off the thin fascia.
  for(const x of posts.slice(1,-1)){
    beam(wood,[x,1.447,3.837],[x,1.825,4.462],.126,.116)
    box(oak,x,1.751,4.18,.132,.108,.829)
    box(light,x,2.079,4.511,.178,.143,.208)
    box(light,x,3.541,4.512,.191,.099,.201)
  }
  for(const [i,x] of posts.entries()){
    if(i)box(wood,(x+posts[i-1])/2,2.049,4.511,x-posts[i-1],.071,.09)
  }
  facade(0,0,0)
  box(wood,6.29,3.674,4.47,12.21,.16,.24)
  for(let j=0;j<40;j++)box(oak,.24+j*.3,3.68,4.64,.114,.127,.321)

  // Tile courses follow the actual hip lines. The upper lap drops into
  // the next row, and each tile curls down over the timber drip edge.
  const center=6.39, half=6.31, ridge=4.96, eave=3.84
  box(dark,center,3.772,1.982,half*2,.135,3.777)
  box(dark,6.12,3.772,4.335,12.08,.135,.951)
  for(const side of [-1,1])for(const end of [false,true]){
    const span=end?2.39:half,run=end?1.62:2.39,inset=end?2.39:1.62
    // Close the roof between the folded courses and the rafters. Without
    // this underlay the sky can peek through at the tips of both hips.
    patch(jade,1,1,(t,v)=>{
      const u=(t*2-1)*(span-inset*v),y=eave+(ridge-eave)*v-.008
      return end?[center+side*(half-run*v),y,2.45+u]:[center+u,y,2.45+side*(2.39-run*v)]
    },(side>0)===end)
    const strips=end?15:42,rows=far?1:end?6:8
    const roll=master?12:far?2:5
    for(let i=0;i<strips;i++){
      const u=t=>((i+t)/strips*2-1)*span
      const limit=t=>Math.min(1,(span-Math.abs(u(t)))/inset)
      const levels=[[0,-.087],[0,.027]]
      for(let j=1;j<=rows;j++){
        if(master)levels.push([(j-.88)/rows,.023],[(j-.19)/rows,.002])
        levels.push([j/rows,.002],[(j-.043)/rows,.046])
        if(j/rows>=Math.max(limit(0),limit(1)))break
      }
      if(levels.at(-1)[0]>.95)levels.pop()
      const amplitude=.092+rand()*.011
      patch(pick(tiles),roll,levels.length-1,(t,_,k,j)=>{
        const [fraction,lip]=levels[j],v=Math.min(limit(t),fraction)
        const curl=(1-cos(tau*t))*.5
        const y=eave+(ridge-eave)*v+lip+(j?amplitude*curl**1.73:0)
        return end?[center+side*(half-run*v),y,2.45+u(t)]:[center+u(t),y,2.45+side*(2.39-run*v)]
      },(side>0)===end,2,(k,j)=>{
        const groove=1-.215*(1-Math.min(1,3*Math.min(k/roll,1-k/roll)))
        return groove*(levels[j][1]<.01?.684:1.093)
      })
    }
  }
  // The ridge cap continues across the last row of tiles, with individual
  // rounded terracotta collars instead of a strip of square blocks.
  // Bed the arched caps in a continuous ridge board. Without this
  // piece the lips clear the troughs of the uppermost tile course.
  box(deep,center,ridge-.027,2.45,9.55,.157,.278)
  for(let i=0;i<31;i++){
    const x=center+(i-15)*.31
    patch(i%3?rim:0x9eb75a,master?16:far?4:7,2,(t,v,_,j)=>{
      const a=Math.PI*(t-.5),r=[.166,.145,.136][j]
      return [x+[-.157,-.122,.157][j],ridge+.036+r*cos(a),2.45+r*sin(a)]
    })
  }
  for(const side of [-1,1]){
    const end=center+side*4.69
    round(jade,end,ridge+.067,2.45,.183,.156,.152,12)
    leaf(rim,end,ridge+.143,2.45,.152,.145,.153)
    for(const dir of [-1,1]){
      const a=[center+side*(half-.023),eave+.012,2.45+dir*2.351],b=[end,ridge+.04,2.45]
      beam(deep,a,b,.172)
      sweep(rim,[[a[0],a[1]+.041,a[2]],[b[0],b[1]+.063,b[2]]],.111,0,8)
    }
  }
  // Timber entrance gable, golden fish and paired laurel sprigs.
  facade(front,0,0)
  const doorX=11.2
  for(const s of [-1,1]){
    const x=doorX+s*.882
    box(wood,x,.924,4.746,.136,1.828,.148)
    box(oak,x,.924,4.82,.075,1.75,.023)
    box(stone,x,.146,4.746,.23,.29,.243)
    beam(wood,[x,1.43,4.74],[x-s*.32,1.773,4.74],.091,.12)
    beam(dark,[doorX,2.351,4.894],[doorX+s*1.06,1.87,4.894],.11,.16)
    beam(rim,[doorX,2.402,4.956],[doorX+s*1.079,1.916,4.956],.067,.039)
    for(let j=0;j<6;j++){
      const z=3.866+j*.191
      beam(pick(tiles),[doorX,2.38,z],[doorX+s*1.072,1.9,z],.123,.199)
    }
    for(let j=0;j<4;j++)leaf(gold,doorX+s*(.21+.081*j),1.889+.018*j*j,4.963,.044,.056,.018)
  }
  for(let i=0;i<14;i++)box(wood,doorX,1.799+i*.036,4.833,1.91-i*.134,.037,.132)
  box(oak,doorX,1.794,4.913,1.942,.095,.115)
  fishRelief(doorX+.033,2.04,4.909,.427)
  for(const s of [-1,1])sweep(gold,[[doorX+s*.196,1.888,4.948],[doorX+s*.362,1.933,4.946],
    [doorX+s*.481,2.044,4.943]],.015,7)
  box(dark,2.648,1.774,4.163,1.18,.115,.894,spin(V(1,0,0),.22))
  for(let j=0;j<6;j++)box(pick(tiles),2.136+.203*j,1.84,4.163,.2,.076,.94,spin(V(1,0,0),.22))

  // Round stair tower. The eastern third is glazed, with stone voussoirs
  // surrounding the clock. Build the drum as alternating rows of wedges.
  facade(0,0,0)
  const cx=12.979,cz=3.86
  const polar=(theta,r)=>[cx+sin(theta)*r,cz+cos(theta)*r]
  function panel(angle,r,y,w,h,d,c){
    const [x,z]=polar(angle,r)
    box(c,x,y,z,w,h,d,spin(up,angle))
  }
  round(far?0xe3bf92:0xa68569,cx,2.399,cz,.89,4.798,.89,36)
  if(!far)for(let row=0;row<19;row++){
    for(let i=0;i<16;i++){
      const t=(i+(row%2)*.5)*tau/16
      if(row>=2&&row<18&&t>.41&&t<2.17)continue
      panel(t,.897,.129+row*.25,.359,.238,.075,pick([0xcda980,0xe6c496,0xf4d4aa,0xe2c09c]))
    }
  }
  // Opaque curved glazing and exterior mullions only.
  for(let i=0;i<6;i++){
    const angle=.38+(i+.5)*.305
    for(let j=0;j<4;j++)panel(angle,.94,1.176+j*.914,.297,.911,.041,pick([0x6abac6,0x5699ac,0x72adb6,0x498799]))
    for(let j=0;j<5;j++)panel(angle,.974,.719+j*.914,.302,.053,.039,oak)
  }
  for(let i=0;i<=4;i++)panel(.38+1.83*i/4,.981,2.546,.042,3.71,.033,wood)
  for(let i=0;i<6;i++)panel(.38+(i+.5)*.305,.929,.609,.292,.198,.049,stone)
  round(stone,cx,.152,cz,.984,.304)
  round(dark,cx,4.762,cz,.998,.105)
  turned(0x598853,cx,4.798,cz,[[1.008,0],[1.008,.044],[.916,.135],[.718,.232],
    [.491,.343],[.246,.425],[.125,.433]],28)
  turned(0xb97736,cx,4.719,cz,[[.967,0],[1.007,.021],[1.007,.068],[.996,.088]],32,7)
  for(let i=0;i<12;i++){
    // Follow the copper dome profile. A straight rib disappears into the
    // convex shoulder when the structure is viewed from below.
    const a=i*tau/12
    const path=[[1.002,.034],[.922,.135],[.728,.238],[.494,.352],[.133,.449]]
    sweep(0x2a5944,path.map(([r,h])=>{
      const [x,z]=polar(a,r)
      return [x,4.798+h,z]
    }),.024,7,5)
  }
  round(0x356545,cx,5.25,cz,.18,.159,.079)
  piece(new T.SphereGeometry(.141,master?24:12,master?16:7),0x9fbb59,cx,5.428,cz,1,1.08,1,undefined,7)
  // Raised clock facing slightly west, away from the glass.
  const az=-.046,cy=4.24
  function dial(x,y,d){
    return [cx+x*cos(az)+d*sin(az),cy+y,cz-x*sin(az)+d*cos(az)]
  }
  const east=spin(up,az).multiply(spin(V(1,0,0),Math.PI/2))
  round(dark,...dial(0,0,.95),.542,.096,.547,40,east)
  turned(0xf9b853,...dial(0,0,.972),[[.527,0],[.544,.037],[.522,.091],[.503,.112],
    [.472,.109],[.45,.08],[.451,.043]],36,7,true)
  round(0xffedc4,...dial(0,0,1.029),.46,.032,.46,40,east)
  for(let i=0;i<12;i++){
    const t=i*tau/12
    const r=i%3?.354:.308
    beam(dark,dial(r*sin(t),r*cos(t),1.053),dial(.409*sin(t),.409*cos(t),1.053),i%3?.027:.044,.021)
  }
  for(const [x,y] of [[-.23,.161],[.284,.214]])beam(0x362026,dial(0,0,1.09),dial(x,y,1.09),.047)
  round(gold,...dial(0,0,1.111),.05,.026,.042,12,east)

  function lantern(x,y,z){
    if(far){
      box(dark,x,y,z-.052,.187,.238,.168)
      box(0xffdc70,x,y,z+.059,.159,.159,.066)
      return
    }
    box(dark,x,y+.155,z-.126,.046,.04,.28)
    for(const s of [-1,1])box(dark,x+s*.071,y,z+.031,.015,.157,.023)
    round(dark,x,y+.101,z,.112,.089,.043,6)
    round(0xffdc70,x,y-.005,z,.07,.15,.095,6)
    round(dark,x,y-.102,z,.05,.054,.092,6)
  }
  facade(front,0,0)
  for(const x of [3.49,5.57,7.79,9.776])lantern(x,1.318,4.013)
  for(const x of [3.626,5.821,7.521,9.725])lantern(x,2.926,4.013)
  for(const x of [10.319,12.08])lantern(x,1.427,4.88)

  // Pots, cascading window boxes, hydrangeas and climbing roses.
  const reds=[0xec4451,0xff7162,0xffb5a3,0xfff4c8]
  const blues=[0x5179d3,0x88aff8,0x9d88df,0xbacedf]
  // Little cup-shaped florets with five curled petals. Vary the plane,
  // spacing and fullness of each flower rather than repeating a diamond.
  const flower=new T.BufferGeometry()
  const pos=[0,0,-.16],idx=[]
  const count=master?30:15
  for(let i=0;i<count;i++){
    const t=tau*(i+.5)/count,lobe=.873+.211*cos(5*t)
    pos.push(cos(t)*lobe,sin(t)*lobe,.19+.17*cos(5*t))
    idx.push(0,i+1,(i+1)%count+1)
  }
  flower.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  flower.setIndex(idx)
  flower.computeVertexNormals()
  function bloom(x,y,z,r,palette){
    const green=pick([0x38733b,0x5e9631,0x7da933,0x406e2c])
    const s=r*(.82+.34*rand()),tilt=rand()*tau
    if(!far)leaf(green,x,Math.max(y,s*.86),z,r,s*.85,r*.81,spin(up,tilt))
    else piece(petal,green,x,Math.max(r,y),z,r*1.2,r,r*.9)
    const count=master?5:3
    for(let i=0;i<count;i++){
      const a=tilt+i*tau/count,t=rand(),radius=s*(.364+.133*t)
      const u=x+.63*r*cos(a),h=y+s*(.703+.38*sin(a)),v=z+r*(.37+.216*t-.23*sin(a))
      const c=pick(palette)
      if(far){
        if(i===0)piece(petal,c,x,y+s*.789,z+r*.552,s*.788,s*.59,s*.594)
        continue
      }
      const q=new T.Quaternion().setFromEuler(new T.Euler(-.692+sin(a)*.299,cos(a)*.627,tilt))
      piece(flower,c,u,h,v,radius,radius,radius,q)
      piece(petal,0xffcf51,u,h+.041*r,v+.04*r,radius*.345,radius*.343,radius*.32,q)
      if(i<2){
        const d=i?1:-1
        piece(petal,green,x+d*.725*r,y-.11*r,z+.596*r,r*.494,r*.74,r*.342,
          new T.Quaternion().setFromEuler(new T.Euler(-.41,0,d*(1.1+t))))
      }
    }
  }
  for(const [i,x] of [4.43,6.67,8.91].entries()){
    box(wood,x,.578,4.007,1.19,.151,.283)
    for(let k=0;k<6;k++)bloom(x-.5+k*.2,.712+rand()*.09,4.082,.153,reds)
    const bx=x-.123
    box(wood,bx,2.389,4.651,.95,.161,.239)
    for(let k=0;k<5;k++){
      bloom(bx-.392+k*.191,2.52+rand()*.056,4.706,.169,reds)
      for(let j=0;j<(k===2?4:k%2?1:2);j++)leaf(pick([0x52832c,0x90b340]),bx-.392+k*.191+rand()*.063,2.423-.114*j,4.788,.1,.133,.085)
    }
    for(const side of [-1,1])beam(dark,[x,3.635,4.299],[x+side*.167,3.183,4.299],.017)
    round(wood,x,3.133,4.299,.098,.151,.193,9)
    for(let k=0;k<3;k++)bloom(x-.159+k*.159,3.215,4.321,.146,i===1?[0xfff5cb,0xffd241]:reds)
  }
  box(0x794e36,6.62,.064,4.168,6.91,.128,.755)
  for(let j=0;j<19;j++)box(pick([0xb59c76,0xd9b88b,0xe5c687]),3.39+.36*j,.092,4.57,.346,.172,.148)
  for(const x of [1.43,3.57,4.44,5.26,5.99,6.73,7.35,8.14,9.05,9.71,12.15]){
    if(live&&x<2)continue
    const z=x<2||live&&x>12?4.609:4.25
    if(x<2||x>9){
      round(0xc67831,x,.151,z,.158,.292,.254,10)
      round(0xe3a349,x,.266,z,.274,.072,.275,10)
      for(let j=0;j<3;j++)bloom(x-.143+j*.143,j===1?.496:.383,z,.185,blues)
    }else for(let j=0;j<3;j++)bloom(x-.192+j*.194,.24+rand()*.103,z,.178+rand()*.069,j===1?[0xfffae4,0xffca47]:reds)
  }
  for(const x of [2.184,3.111]){
    box(oak,x,.881,4.492,.094,1.658,.127)
    box(stone,x,.146,4.492,.183,.292,.214)
  }
  facade(0,0,0)
  for(let i=0;i<14;i++){
    const x=12.413+sin(i*.66)*.098
    bloom(x,.197+i*.164,4.684,.148+rand()*.068,reds)
    leaf(0x699336,x+.15*cos(i*2),.34+i*.146,4.73,.125,.088,.089)
  }
  // Side and rear elevations use the same two storeys and a continuous sill.
  function wall(width,bays,side){
    const bay=width/bays
    box(oak,width/2,1.905,.044,width,.145,.113)
    box(wood,width/2,3.601,.042,width,.17,.117)
    const courses=Math.round(width/.39), step=width/courses
    if(far)box(brick[1],width/2,.527,.008,width,.605,.04)
    else for(let j=0;j<4;j++)for(let i=0;i<courses+(j%2);i++){
      const l=Math.max(0,i-j%2*.5)*step,r=Math.min(width,(i+1-j%2*.5)*step)
      box(pick(brick),(l+r)/2,.294+j*.154,.008,r-l-.009,.145,.04)
    }
    for(let i=0;i<=bays;i++){
      const x=T.MathUtils.clamp(i*bay,.067,width-.067)
      box(oak,x,1.9,.032,.128,3.5,.121)
      for(const sign of [-1,1])if(!(sign<0&&!i||sign>0&&i===bays))
        beam(wood,[x,3.263,.066],[x+sign*.34,3.594,.066],.084)
      if((!side&&[2,4].includes(i))||side==='left'&&i===1)lantern(x,2.514,.169)
      if(i===bays)continue
      const mid=(i+.5)*bay
      for(const y of [1.152,2.769])windowBay(mid,y,.053,1.004,.83)
      if(side||i%2===0){
        box(wood,mid,.674,.129,1.063,.126,.147)
        for(let j=0;j<6;j++)bloom(mid-.43+j*.172,.793+rand()*.066,.133,.121,reds)
      }
      box(stone,mid,.051,.119,bay,.102,.197)
      for(let k=0;k<7;k++){
        const px=mid+(k-3)*.238
        bloom(px,.195+rand()*.093,.094,.148,k%5===0?blues:k%3?[0xfff7dc]:reds)
      }
    }
    const rafters=Math.round(width/.3)
    for(let j=0;j<rafters;j++)box(oak,(j+.5)*width/rafters,3.67,.118,.104,.119,.193)
  }
  facade(12.73,.36,Math.PI)
  wall(12.42,6)
  facade(.31,.36,-Math.PI/2)
  wall(live?3.4:3.915,2,'left')
  for(let i=0;i<19;i++){
    const x=.131+.074*sin(i*.71),y=.157+i*.15
    bloom(x,y,.119,.121,i%2?reds:[0xffede3])
    bloom(-.004,y,.161-x*.33,.101,reds)
  }
  facade(12.73,2.991,Math.PI/2)
  wall(2.631,1,'right')
  return finish()
}
