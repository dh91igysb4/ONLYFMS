// All dimensions in map tiles. Axles run along Z and both wheel treads sit
// exactly on the rail head. The floor of a gallery is at .68, independent of
// the height of the shelf carrying its siding.
import * as T from 'three'
import {joinery} from './architecture.mjs'
import {randomStream} from './scenery.mjs'

const {sin,cos,PI}=Math, sides=[-1,1],tau=2*PI
const iron=0x293842,steel=0x64768a,polish=0xb3beba,brass=0xd99340,bronze=0x995328,
  amber=0xf5b84f,oak=0xca823d,cedar=0xad6032,bark=0x764024,tar=0x593226
const normal=new T.Vector3(0,1,0)
const forward=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)
const vec=a=>new T.Vector3(...a)
const rail=.36,tread=.15,axle=.36,radius=axle-tread
const blue=[0x223246,0x37415a,0x505e79,0x226eb1,0x52e8ff,0xd2ffff]

// Closed, mitred octagons. Each section gives height, half-width, half-
// depth, and the width of its corner cut. A tapered plank has a true inside
// face. Even in clay the cart is a hollow hopper rather than a solid stack.
function ring(k,col,x,y,z,profile,finish){
  const loops=profile.map(([h,w,d,c])=>[
    [-w+c,h,d],[w-c,h,d],[w,h,d-c],[w,h,-d+c],
    [w-c,h,-d],[-w+c,h,-d],[-w,h,-d+c],[-w,h,d-c]
  ])
  const vertices=[],index=[]
  for(let i=0;i<8;i++){
    const n=(i+1)%8,start=vertices.length/3
    for(let j=0;j<loops.length;j++){
      vertices.push(...loops[j][i],...loops[j][n])
      if(j===0)continue
      const a=start+2*j-2
      index.push(a,a+1,a+2,a+1,a+3,a+2)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(index);g.computeVertexNormals()
  k.piece(g,col,x,y,z,1,1,1,undefined,finish,i=>.84+.18*(i%(2*loops.length)<5?1:.32))
}

function fitting(k,quality){
  const {master,turned,sweep,eased}=joinery(k,quality)
  const n=master?2:1
  function rivet(x,y,z,r=.032,col=brass,side=1){
    const geom=new T.CylinderGeometry(r*.73,r,r*.61,6*n)
    k.piece(geom,col,x,y,z,1,1,1,side>0?forward:forward.clone().invert(),7)
  }
  function bar(col,a,b,w,d,finish=7){
    const v=vec(b).sub(vec(a)),mid=vec(a).lerp(vec(b),.5)
    k.box(col,mid.x,mid.y,mid.z,w,v.length(),d,
      new T.Quaternion().setFromUnitVectors(normal,v.normalize()),finish)
  }
  // The knot belongs to a beam face. Its split and long grain curve around
  // the interruption, with a shallow relief instead of a flat painted decal.
  function knot(x,y,z,u,v,size){
    const point=(a,b)=>[x+a*u-b*v,y+a*v+b*u,z]
    const points=Array.from({length:9},(_,i)=>point(.066*cos(i*PI/4),.028*sin(i*PI/4)))
    sweep(tar,points,.008,3,4)
    for(const d of sides){
      const fibre=[]
      for(let i=-3;i<=3;i++)fibre.push(point(size*i/3,d*(.087-.043*Math.exp(-2*i*i))+.009*sin(i+u)))
      sweep(d>0?bark:oak,fibre,.006,3,4)
    }
  }
  return {master,n,rivet,bar,turned,sweep,eased,knot}
}

// The brass reservoir, burner chamber, globe, wire guards and pivoting
// handle all share a flame-centred origin with the screen-space light.
export function lamp(k,x,y,z,lights=[],quality=k.quality||'game'){
  const {sweep,turned,rivet,master}=fitting(k,quality)
  lights.push([x,y,z+.022,0xff982f,2.29])
  if(quality==='far'){
    k.round(brass,x,y-.187,z,.15,.105,.106,6)
    k.round(0xffdc70,x,y-.009,z,.125,.267,.105,7)
    k.round(iron,x,y+.178,z,.181,.134,.071,7)
    k.box(bronze,x,y+.314,z,.035,.159,.036)
    return
  }
  turned(iron,x,y,z,[[0,-.24],[.13,-.24],[.155,-.22],[.155,-.175],[.138,-.148],[.088,-.135],[0,-.135]],10,7)
  turned(brass,x,y,z,[[.148,-.212],[.16,-.202],[.16,-.178],[.145,-.158]],10,7)
  turned(0xffdc70,x,y,z,[[.083,-.145],[.124,-.091],[.129,-.035],[.117,.067],[.099,.141]],12,4)
  turned(iron,x,y,z,[[0,.11],[.175,.111],[.175,.14],[.154,.154],[.091,.205],[.084,.248],[0,.25]],12,7)
  turned(brass,x,y,z,[[.168,.117],[.182,.121],[.182,.139],[.163,.146]],12,7)
  turned(amber,x,y,z,[[.077,.228],[.101,.23],[.097,.249],[.069,.264],[0,.264]],10,7)
  for(const s of sides){
    sweep(bronze,[[x+s*.112,y-.159,z],[x+s*.167,y-.08,z],[x+s*.168,y+.094,z],[x+s*.083,y+.189,z]],.019,7)
    rivet(x+s*.148,y+.132,z+.103,.027,amber)
    // Crossed protective wires clear the bulge of the globe.
    for(const m of sides){
      const wire=[]
      for(let i=0;i<=6;i++){
        const t=i/6,a=m*(t-.5)*1.9
        wire.push([x+sin(a)*.138,y-.164+t*.287,z+s*cos(a)*.138])
      }
      sweep(iron,wire,.0075,7,4)
    }
  }
  if(master)for(let i=0;i<10;i++){
    const a=i*tau/10
    k.leaf(0x191827,x+.092*sin(a),y+.209,z+.092*cos(a),.009,.014,.009)
  }
  sweep(iron,[[x-.15,y+.136,z],[x-.164,y+.253,z],[x-.112,y+.352,z],[x,y+.39,z],
    [x+.112,y+.352,z],[x+.164,y+.253,z],[x+.15,y+.136,z]],.014,7)
}

// A six-spoke iron casting. The flange runs inside the gauge and below the
// polished contact strip, the nave stands proud of the outer face.
function wheels(k,x,y,z,quality){
  const {n,bar,turned,rivet}=fitting(k,quality)
  for(const end of sides){
    const u=x+end*.44,v=y+axle
    k.round(iron,u,v,z,.056,.96,.056,9*n,forward)
    for(const s of sides){
      const w=z+s*rail
      if(quality==='far'){
        k.round(steel,u,v,w,radius,.1,radius,9,forward)
        k.round(iron,u,v,w+.054*s,.157,.027,.157,8,forward)
        k.round(brass,u,v,w+.081*s,.058,.046,.058,6,forward)
        continue
      }
      const section=(c,profile)=>{
        const points=profile.map(([r,h])=>[r,h*s])
        turned(c,u,v,w,s<0?points.reverse():points,14,7,true)
      }
      section(steel,[[.147,-.045],[.216,-.069],[.244,-.063],[.244,-.045],
        [.208,-.032],[radius,.043],[.196,.059],[.157,.059],[.147,.046],[.147,-.045]])
      section(polish,[[.209,-.026],[radius+.002,-.023],[radius+.002,.025],[radius,.032]])
      section(iron,[[.049,-.043],[.088,-.04],[.078,.066],[.063,.087],[.042,.087]])
      for(let i=0;i<6;i++){
        const a=i*PI/3+.137*end
        bar(steel,[u+.066*cos(a),v+.066*sin(a),w],[u+.17*cos(a),v+.17*sin(a),w],.036,.057)
      }
      rivet(u,v,w+s*.112,.049,brass,s)
      k.box(iron,u,y+.45,z+s*.223,.169,.209,.103,undefined,7)
    }
  }
}

export function cart(k,x,y,z,p=blue,quality=k.quality||'game'){
  const {eased,bar,sweep,rivet,master,knot}=fitting(k,quality)
  wheels(k,x,y,z,quality)
  eased(iron,x,y+.576,z,1.48,.118,.69,.027,7)
  // The wheel crown is at .57. All outside planks start above this plane.
  const base=.622,top=1.16
  const flare=(h,offset=0)=>[h,.64+.31*(h-base)+offset,.383+.294*(h-base)+offset,.078]
  if(quality==='far'){
    ring(k,cedar,x,y,z,[flare(base),flare(top)],3)
    ring(k,iron,x,y,z,[flare(top-.053,.027),flare(top+.021,.027),flare(top+.021,-.119)],7)
    k.box(tar,x,y+1.076,z,1.489,.075,.995)
    for(const s of sides)for(const m of sides)
      bar(steel,[x+s*.525,y+base,z+m*.403],[x+s*.614,y+top,z+m*.563],.089,.048)
    for(let j=0;j<10;j++){
      const a=2.4*j,r=Math.sqrt(j/10)
      k.leaf(p[j%4?j%3:4],x+.57*r*sin(a),y+1.389-.19*r*r,z+.31*r*cos(a),.28,.222,.244)
    }
    return
  }
  eased(tar,x,y+base,z,1.268,.071,.761,.021,3)
  for(let i=0;i<3;i++){
    const a=base+i*.18,b=a+.174
    ring(k,[0x873e27,0xad542c,0xbd6a36][i],x,y,z,
      [flare(a,-.012),flare(a+.014),flare(b-.015),flare(b,-.009),flare(b,-.076),flare(a,-.076),flare(a,-.012)],3)
  }
  for(const h of [base+.041,top-.011]){
    ring(k,iron,x,y,z,[flare(h-.049,.015),flare(h-.038,.034),flare(h+.026,.034),flare(h+.042,.019),
      flare(h+.042,-.081),flare(h+.027,-.089),flare(h-.048,-.089),flare(h-.049,.015)],7)
    ring(k,steel,x,y,z,[flare(h+.013,.036),flare(h+.028,.036),flare(h+.036,.026)],7)
  }
  for(const s of sides){
    for(const m of sides){
      const half=h=>.383+.294*(h-base)
      const plank=h=>[x+m*(.525+.166*(h-base)),y+h,z+s*(half(h)+.021)]
      bar(steel,plank(base+.03),plank(top-.035),.086,.05)
      for(const h of [base+.068,.889,top-.052]){
        const [u,v,w]=plank(h)
        rivet(u,v,w+.032*s,.028,amber,s)
      }
    }
    // Enamelled diamond and stamped ore seam on each side wall.
    const face=(u,h,d)=>[x+u,y+h,z+s*(.383+.294*(h-base)+d)]
    for(const [scale,c,d] of [[1,brass,.012],[.81,iron,.027]]){
      const [u,v,w]=face(0,.887,d)
      const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),s*.286)
      q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),PI*.25))
      k.box(c,u,v,w,.241*scale,.241*scale,.022,q,7)
    }
    for(const m of sides)bar(amber,face(.056*m,.867,.047),face(0,.936,.047),.022,.017)
    if(master)knot(x+.32,y+.924,z+s*.475,1,0,.15)
    // Shackle and steel draft plate project from each end of the chassis.
    k.box(steel,x+s*.741,y+.561,z,.089,.112,.354,undefined,7)
    sweep(iron,[[x+s*.76,y+.551,z-.107],[x+s*.876,y+.515,z-.097],[x+s*.907,y+.509,z],
      [x+s*.876,y+.515,z+.097],[x+s*.76,y+.551,z+.107]],.024,7,6)
  }
  // Compacted fines follow the hopper taper from the floor at .657 up to
  // the loose stones. The curved crest protrudes above this bearing layer.
  const fines=new T.CylinderGeometry(1,.806,.521,4,1,false,PI/4)
  k.piece(fines,p[0],x,y+.906,z,.986,1,.604,undefined,6)
  const rand=randomStream(953)
  k.leaf(p[0],x,y+1.025,z,.743,.315,.47)
  const rock=new T.DodecahedronGeometry(1,0)
  for(let i=0;i<22;i++){
    const a=i*2.39996,r=Math.sqrt(i/22),u=x+.592*r*cos(a),w=z+.322*r*sin(a)
    const v=y+1.336-.19*r*r,size=.148+.053*rand()
    const q=new T.Quaternion().setFromEuler(new T.Euler(rand()*2,rand()*3,rand()*2))
    k.piece(rock,p[i%3],u,v,w,size*1.15,size*.833,size,q,6,j=>.88+.21*cos(Math.floor(j/9)+i))
    if(i%4===0||i===7){
      const tilt=new T.Quaternion().setFromEuler(new T.Euler(.46*sin(a),a,.6*cos(a)))
      const tip=new T.Vector3(0,.122,0).applyQuaternion(tilt)
      k.piece(new T.CylinderGeometry(.072,.106,.213,5,1,true),p[3],u,v+.115,w,1,1,1,tilt,2)
      k.piece(new T.CylinderGeometry(.022,.073,.09,5),p[4],u+1.23*tip.x,v+.115+1.23*tip.y,w+1.23*tip.z,1,1,1,tilt,2)
    }
  }
}

export function siding(k,x,y,z,p=blue,lights=[],quality=k.quality||'game'){
  const {eased,bar,sweep,master}=fitting(k,quality)
  const rand=randomStream(327)
  for(const s of sides){
    eased(tar,x,y-.174,z+s*.367,4.66,.251,.255,.029,3)
    // I-shaped rail. The lighter head is worn by the wheels.
    k.box(iron,x,y+.068,z+s*rail,4.677,.029,.119,undefined,7)
    k.box(steel,x,y+.094,z+s*rail,4.67,.056,.043,undefined,7)
    eased(polish,x,y+tread-.018,z+s*rail,4.685,.036,.079,.008,7)
    for(const d of sides){
      const u=x+d*2.106,w=z+s*rail
      bar(iron,[u+d*.12,y+.132,w],[u-d*.052,y+.366,w],.081,.116)
      k.box(bronze,u-d*.064,y+.237,w,.085,.237,.116,undefined,7)
    }
  }
  for(let i=-6;i<=6;i++){
    const u=x+.362*i+.014*rand()
    k.box([bark,cedar,0x94512e][(i+6)%3],u,y,z,.247,.114,1.13+.134*rand())
    if(quality==='far')continue
    for(const s of sides){
      const w=z+s*(rail+.069)
      k.box(steel,u,y+.071,w,.053,.042,.061,undefined,7)
      if(master)k.round(brass,u,y+.09,w,.026,.02,.022,6)
    }
  }
  // Service lamp hung from the back side so it clears the rolled edge.
  const u=x-1.814,w=z-.514
  eased(bark,u,y+.604,w,.118,1.275,.124,.011,3)
  sweep(iron,[[u,y+1.161,w],[u,y+1.278,w],[u,y+1.335,w+.189],
    [u,y+1.321,w+.379],[u,y+1.253,w+.408],[u,y+1.231,w+.363]],.024,7,6)
  lamp(k,u,y+.858,w+.372,lights,quality)
  cart(k,x,y,z,p,quality)
}

// A crown wheel stands between two bearing cheeks. Chain links nest at
// right angles and wrap around the groove, ending in a raised lifting eye.
function hoist(k,x,y,z,quality){
  const {bar,sweep,turned,rivet,eased,master}=fitting(k,quality)
  const r=.405,w=z+.297
  if(quality==='far'){
    k.box(iron,x,y-.194,z,.19,.613,.463,undefined,7)
    turned(iron,x,y,w,[[.334,-.068],[.433,-.068],[.433,.072],[.334,.072],[.334,-.068]],22,7,true)
    for(let i=0;i<4;i++){
      const a=i*PI/4
      bar(bronze,[x-.357*cos(a),y-.357*sin(a),w],[x+.357*cos(a),y+.357*sin(a),w],.063,.047)
    }
    for(const s of sides)k.box(steel,x+s*r,y-.226,w,.039,.5,.035,undefined,7)
    k.round(brass,x,y,w,.097,.319,.097,7,forward)
    return
  }
  for(const s of sides){
    const u=z+.184*s
    eased(bark,x,y-.218,u,.181,.671,.096,.021,3)
    k.box(steel,x,y+.016,u,.205,.192,.103,undefined,7)
  }
  k.round(iron,x,y,z,.078,.987,.078,12,forward)
  turned(iron,x,y,w,[[.323,-.077],[.425,-.077],[.441,-.065],[.441,-.036],[.385,-.023],
    [.385,.023],[.441,.036],[.441,.065],[.425,.077],[.323,.077],[.323,-.077]],21,7,true)
  turned(brass,x,y,w,[[.366,.075],[.37,.084],[.407,.084],[.412,.075]],21,7,true)
  turned(steel,x,y,w,[[.064,-.062],[.153,-.062],[.128,.091],[.092,.098],[.064,.092]],16,7,true)
  for(let i=0;i<8;i++){
    const a=i*tau/8
    bar(bronze,[x+.103*cos(a),y+.103*sin(a),w],[x+.346*cos(a),y+.346*sin(a),w],.053,.064)
  }
  rivet(x,y,z+.479,.084,amber)
  rivet(x,y,z-.481,.084,brass,-1)
  const step=PI/11
  for(let i=-4;i<=15;i++){
    const a=Math.max(0,Math.min(i,11))*step
    const u=x-r*cos(a),v=y+r*sin(a)-Math.max(0,-i,i-11)*r*step
    const pts=[]
    for(let j=0;j<=8;j++){
      const along=.079*sin(j*tau/8),across=.042*cos(j*tau/8)
      pts.push([u+along*sin(a)+(i%2?0:across*cos(a)),v+along*cos(a)-(i%2?0:across*sin(a)),w+(i%2?across:0)])
    }
    sweep(i%2?0x4c5669:steel,pts,.014,7,4)
  }
  const lo=y-4*r*step
  sweep(brass,[[x+r,lo-.05,w],[x+r,lo-.13,w],[x+r+.077,lo-.191,w],
    [x+r+.133,lo-.148,w],[x+r+.143,lo-.098,w]],.026,7,master?7:5)
  k.box(steel,x-r,lo-.089,w,.087,.115,.087,undefined,7)
}

export function support(k,x,z,y,width,lights=[],smelter=false,quality=k.quality||'game'){
  const {master,eased,rivet,sweep,knot}=fitting(k,quality)
  // Even at width 2.41 the curved knees clear a two-tile-high walker
  // across a one-tile-wide strip down the centre of the gallery.
  const h=Math.max(y,2.87),foot=.54,span=width/2
  if(quality==='far'){
    k.box(cedar,x,h+.165,z,width+.936,.343,.412)
    for(const s of sides){
      const u=x+s*span
      k.box(bark,u,(foot+h)/2,z,.339,h-foot,.356)
      k.box(iron,u,.734,z,.411,.447,.408)
      k.box(iron,u,h+.143,z,.328,.371,.458)
      k.beam(cedar,[u,h-.556,z],[u-s*.737,h+.051,z],.19,.241)
      lamp(k,u,h-.352,z+.393,lights,quality)
    }
    if(smelter)hoist(k,x,h+.586,z,quality)
    return
  }
  for(const s of sides){
    const u=x+s*span
    const profile=[[foot,.189,.19,.033],[.97,.166,.179,.033],[h-.621,.153,.172,.027],[h+.013,.174,.176,.024]]
    ring(k,bark,u,0,z,profile,3)
    eased(iron,u,.708,z,.422,.312,.418,.034,7)
    for(const v of [.931,h-.67]){
      const a=v<1?.19:.179
      ring(k,steel,u,v,z,[[-.082,a-.04,.146,.024],[-.075,a,.197,.029],
        [.081,a,.197,.028],[.086,a-.035,.146,.024]],7)
      for(const m of sides)rivet(u,v,z+m*.203,.037,brass,m)
    }
    for(const m of sides){
      const w=z+m*.177
      // Hand-cut grain and a split travelling along the arris.
      if(m>0)knot(u,1.545,w,0,1,.411)
      sweep(tar,[[u-.097,1,w],[u-.064,1.318,w],[u-.071,1.385,w],
        [u-.038,1.48,w],[u-.063,1.617,w],[u-.077,h-.73,w]],.008,3,4)
      if(master)sweep(oak,[[u+.091,1.109,w],[u+.074,1.29,w],[u+.119,h-.801,w]],.005,3,4)
    }
    // Concave knee bears against both cap and post. The underside curves
    // up from the bracket and leaves extra room for the angler's hood.
    const reach=Math.min(.813,span-.397)
    const cut=new T.Shape()
    cut.moveTo(.112,-.58);cut.lineTo(.229,-.58)
    cut.bezierCurveTo(.268,-.39,.55*reach,-.242,reach,-.122)
    cut.lineTo(reach,.027);cut.lineTo(reach-.21,.027);cut.lineTo(.112,-.388);cut.closePath()
    const brace=new T.ExtrudeGeometry(cut,{depth:.217,steps:1,bevelSegments:master?3:1,
      bevelThickness:.012,bevelSize:.012,curveSegments:master?10:5})
    k.piece(brace,cedar,u,h,z+s*.1085,1,1,1,s>0?new T.Quaternion().setFromAxisAngle(normal,PI):undefined,3)
    // A hanging iron pin is tied into the head strap above the post.
    const w=z+.393
    sweep(iron,[[u,h+.127,z+.198],[u,h+.127,w+.047],[u,h+.049,w+.052],
      [u,h+.021,w],[u,h+.043,w-.03]],.023,7)
    lamp(k,u,h-.352,w,lights,quality)
    // A small end-grain tenon through the upper cap.
    eased(oak,u,h+.369,z,.207,.119,.192,.019,3)
  }
  eased(cedar,x,h+.165,z,width+.936,.343,.412,.04,3)
  const cap=span+.425
  for(const m of sides){
    const w=z+m*.214
    for(const s of sides){
      const u=x+s*span
      eased(iron,u,h+.139,w,.341,.377,.052,.018,7)
      for(const d of sides){
        rivet(u+d*.098,h+.237,w+m*.033,.037,brass,m)
        rivet(u+d*.098,h+.046,w+m*.033,.028,steel,m)
      }
      k.box(steel,u+s*.292,h+.168,z,.076,.361,.437,undefined,7)
      k.box(oak,x+s*(cap+.04),h+.17,z,.016,.256,.342,undefined,3)
    }
    const streak=[]
    for(let j=0;j<=12;j++)streak.push([x+span*(j/6-1),h+.07+.021*sin(j*1.89)+.017*cos(j),w])
    sweep(bark,streak,.009,3,4)
  }
  knot(x-span*.524,h+.181,z+.211,1,0,.313)
  if(smelter)hoist(k,x,h+.586,z,quality)
}
