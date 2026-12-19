// Pier fittings are modelled in dock coordinates so they move with the lot.
// The open lane between the bollards is kept clear on both piers.
import * as T from 'three'
const {PI,sin,cos}=Math,tau=2*PI
const side=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)
const flax=0xe2ae67,tar=0x283942,orange=0xe05b32,cream=0xffebba,sea=0x337a7c
function line(k,tint,path,r,n=14,finish=0){
  const shape=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)))
  const wire=new T.TubeGeometry(shape,n,r,5,false)
  k.piece(wire,tint,0,0,0,1,1,1,undefined,finish)
}
function net(k,z,step,x){
  const s=x>1?1:-1
  function knot(i,j){
    const t=(i+.5*(j%2))/12,w=sin(PI*t),v=j/5
    const u=t*(step-.31)+.155
    const y=.767-.151*sin(PI*u/step)-v*(.218+.263*w)
    return [x+s*(.027+.144*sin(v*2.4)*w+.069*v),y,z+u]
  }
  for(let j=0;j<5;j++){
    for(let i=0;i<12;i++){
      const mid=knot(i,j%2?j:j+1)
      for(const p of [i,i+1])k.rod(j%2?0x47706a:0x325659,knot(p,j%2?j+1:j),mid,.011,.012,4)
    }
  }
  for(let i=0;i<12;i++){
    if(i<11)k.rod(tar,knot(i,5),knot(i+1,5),.019)
    if(!(i%3))k.ball(i===3?orange:cream,...knot(i,0),.056,.064,.079)
  }
  for(const i of [0,11]){
    const p=knot(i,5)
    k.rod(0x75928c,p,[x,.658,z+(i?step:0)],.017)
  }
}
function buoy(k,x,z,r,n){
  const t= x>1?1:-1
  const a=x+t*.235
  line(k,flax,[[x,.822,z],[x+t*.168,.835,z+.056],[a,.69,z],[a,.54,z]],.021,8)
  const profile=[[.01,-1],[.49,-.91],[.83,-.62],[.96,-.27],[.97,.17],[.82,.59],[.39,.933],[.12,1]]
  for(const [from,to,c] of [[0,3,n?orange:sea],[3,4,cream],[4,7,n?orange:sea]]){
    const pts=profile.slice(from,to+1).map(([u,v])=>new T.Vector2(u*r,v*r*1.39))
    k.piece(new T.LatheGeometry(pts,12),c,a,.362,z)
  }
  k.round(tar,a,.563,z,.056,.089,.048,8)
  k.ring(0xc48336,a,.618,z,.043,.013,undefined,12)
}
export function dockGear(k,d){
  const short=d===4,step=(d-.406)/(short?2:4)
  net(k,.203,step,short?.168:1.832)
  buoy(k,.168,.203+step,.149,false)
  buoy(k,1.832,.203+(short?2:3)*step,.148,true)
  if(short){
    // Cargo is kept on the town side, away from the starboard gangway.
    for(let n=0;n<2;n++){
      const y=.444+.236*n,u=.471-.044*n,v=1.153-.062*n
      k.box(0x80402b,u,y,v,.56,.064,.687)
      for(const i of [-1,1]){
        for(const j of [-1,1])k.box(0x814333,u+.249*i,y+.095,v+.315*j,.054,.222,.052)
        for(const b of [.064,.169]){
          k.box(n?0xc47639:0xdc9851,u+.273*i,y+b,v,.042,.082,.7)
          k.box(0xd49451,u,y+b,v+.34*i,.523,.082,.042)
        }
      }
      for(let j=0;j<4;j++){
        const z=v+.142*(j-1.5)
        k.ball(j%2?0x578991:0x487788,u,y+.141,z,.19,.066,.067)
        k.leaf(0x326376,u-.188,y+.141,z,.066,.033,.081)
        k.leaf(cream,u+.088,y+.196,z,.021,.013,.021)
      }
    }
    return
  }
  // A single continuous hawser spirals over the planks and runs to a post.
  const coils=[]
  for(let i=0;i<=78;i++){
    const a=.397*i,r=.087+.00225*i
    coils.push([.459+r*cos(a),.45+i*.00066,4.081+r*sin(a)])
  }
  coils.push([.609,.455,3.76],[.403,.457,3.58],[.27,.577,3.477],[.112,.726,3.38])
  line(k,flax,coils,.025,90)
  // Turned, rolled-rim enamel pail with a bail, a water line and interior.
  const profile=[[0,0],[.155,0],[.162,.034],[.216,.371],[.226,.395],[.202,.398],[.141,.036],[0,.036]]
  k.piece(new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),22),0x388b9e,.388,.428,5.248)
  k.round(0x214d61,.388,.704,5.248,.182,.006,.182,18)
  k.ring(cream,.388,.815,5.248,.216,.016,side)
  line(k,tar,Array.from({length:11},(_,i)=>[.388+.229*cos(i*PI/10),.77+.252*sin(i*PI/10),5.248+.12*sin(i*PI/10)]),.013,16,7)
  for(const s of [-1,1])k.ball(0xc48336,.388+.212*s,.77,5.248,.031,.035,.029)
  // Return the curved side rails to the deck and run the first rung
  // above the waterline so it reads as a ladder at low camera angles.
  for(const z of [5.542,6.083]){
    k.box(tar,1.892,.437,z,.141,.033,.11)
    line(k,0xc48336,[[1.89,.445,z],[1.904,.645,z],[2.024,.684,z],[2.126,.586,z],[2.126,-.21,z]],.032,13,7)
  }
  for(const y of [-.116,.081,.278,.475])k.rod(0xc48336,[2.126,y,5.54],[2.126,y,6.083],.034)
  net(k,.203+2*step,step,1.832)
}
export function wheelhouse(k){
  // A curved pennant, not a rigid rectangle. Duplicate the back to make
  // the sail readable from shore and from the reverse angle.
  for(const s of [-1,1]){
    const g=new T.PlaneGeometry(1,1,12,3),p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const t=.5-s*p.getX(i),y=p.getY(i)
      p.setXYZ(i,1.444-.742*t,2.465+.266*y*(1.-.39*t)-.049*t*t,1+.079*t*sin(7*t+y*.5))
    }
    g.computeVertexNormals()
    k.piece(g,0xd44332,0,0,0,1,1,1,undefined,9)
  }
  for(const x of [1.725,2.755]){
    for(const s of [-1,1]){
      const z=1+.676*s
      k.rod(cream,[x,1.042,z],[x,1.61,z],.019)
      k.rod(tar,[x-.08,1.46,z],[x+.076,1.46,z],.013)
    }
  }
  // Handrails and a brass signal horn bolted to the wheelhouse roof.
  for(const s of [-1,1]){
    const z=1+.606*s
    k.rod(tar,[1.65,1.798,z],[2.82,1.798,z],.016)
    for(const u of [1.65,2.23,2.82])k.rod(tar,[u,1.686,z],[u,1.804,z],.014)
    k.ball(s<0?0xdc4632:sea,2.82,1.782,z,.054,.063,.054)
  }
  k.round(tar,2.756,1.78,1.33,.056,.142,.056)
  k.rod(0xc48336,[2.604,1.863,1.33],[2.898,1.863,1.33],.044,.096,12)
  k.rod(tar,[2.889,1.863,1.33],[2.901,1.863,1.33],.074,.077,12)
}
export function seaBreeze(material,clock){
  const base=material.onBeforeCompile
  material.customProgramCacheKey=()=>'signal-flag'
  material.onBeforeCompile=shader=>{
    base(shader)
    shader.uniforms.sailTime=clock
    shader.vertexShader='uniform float sailTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(paint==9.){
        float t=clamp((1.444-position.x)/.742,0.,1.);
        transformed.z+=.138*t*sin(8.*t-4.8*sailTime);
        transformed.y+=.049*t*sin(6.4*t-3.1*sailTime);
      }else if(paint==10.){
        float billow=clamp((1.756-position.y)/.857,0.,1.);
        transformed.z+=.084*billow*sin(6.*position.x+billow*3.-3.6*sailTime);
        transformed.x+=.054*billow*billow*cos(3.4*billow-2.37*sailTime);
      }
    `)
  }
}

// A two-sided cloth panel, sewn around the brass rod. Its swallow-tail and
// little gilt fish mirror the harbour motif on the town hall.
export function fishBurgee(k,sign){
  const ink=0x213f52,gilt=0xffcc65,livery=sign>0?0x146374:0xbc4836
  const x=u=>.5+sign*(.161+.62*u)
  k.rod(0xc48336,[.5,1.816,.5],[x(1.112),1.816,.5],.032)
  k.ball(0xc48336,x(1.112),1.816,.5,.059,.059,.059)
  for(const u of [.075,.925])k.ring(0xc48336,x(u),1.79,.5,.057,.013,new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),PI/2),10)
  const knot=(u,v,side)=>[x(u),1.756-.857*v+.113*(1.-Math.abs(u*2-1))*v**5,
    .5+.043*sin(2.2*PI*u+v)*(.31+.69*v)+side*.009]
  for(const side of [-1,1]){
    function applique(color,m,n,uv,height){
      const g=new T.PlaneGeometry(1,1,m,n),pos=g.attributes.position
      for(let i=0;i<pos.count;i++){
        const u=pos.getX(i)*sign*side+.5,v=.5-pos.getY(i)
        const [a,b]=uv(u,v)
        pos.setXYZ(i,...knot(a,b,side*height))
      }
      g.computeVertexNormals()
      k.piece(g,color,0,0,0,1,1,1,undefined,10)
    }
    applique(livery,16,10,(u,v)=>[u,v],1)
    for(const x of [.068,.932])applique(cream,1,9,(u,v)=>[x+.019*u,v],1.34)
    for(const y of [.1,.908])applique(cream,16,1,(u,v)=>[u,y+.015*v],1.48)
    applique(gilt,15,5,(u,v)=>[.279+.532*u,.467+.25*(v-.5)*sin(PI*u)**.66],2)
    applique(gilt,6,4,(u,v)=>[.161+.204*u,.467+.264*(v-.5)*(1.-.914*u)],1.88)
    applique(ink,7,3,(u,v)=>[.623+.081*u,.45+.057*(v-.5)*sin(PI*u)**.6],2.63)
  }
}

// Reclaimed quay stones survive in short fans at the base of the steps.
// Keep the thin exposed crowns almost flush with the walk surface.
export function paving(k,world,rand){
  wayfinder(k,world)
  const palette=[0xd0a575,0xe5bf8d,0xe3c198,0xe2b277,0xdab78d,0xd8ab79]
  const stone=new T.IcosahedronGeometry(1,1)
  const p=stone.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    p.setXYZ(i,Math.sign(x)*Math.abs(x)**.69,Math.sign(y)*Math.abs(y)**.37,Math.sign(z)*Math.abs(z)**.6)
  }
  stone.computeVertexNormals()
  const up=new T.Vector3(0,1,0),q=new T.Quaternion()
  for(const [x,z,facing] of [[11.5,13.08,1],[25.5,13.08,1],[39.5,13.08,1],[25,20.86,-1]]){
    for(let course=0;course<4;course++){
      const r=1.67+.264*course
      for(let i=-4;i<=4;i++){
        if(rand()<(course===3?.69:.07*course)||Math.abs(i)*.344>r*.728)continue
        const a=(i+(course%2)*.48+rand()*.14)*.339/r
        const u=x+r*sin(a),v=z+facing*(r*cos(a)-1.19)
        if(world.tiles[Math.floor(v)]?.[Math.floor(u)]!=='path')continue
        k.piece(stone,palette[Math.floor(rand()*palette.length)],u,.985+.005*rand(),v,.148+.034*rand(),.018+.014*rand(),.119+.013*rand(),q.setFromAxisAngle(up,facing*a+.114*(rand()-.5)),5)
      }
    }
  }
}

// A worn compass set flush into the sand where the three shop streets
// meet the quay. The inlay is part of the existing ground-detail draw.
function wayfinder(k,world){
  const x=25.48,z=18.72
  for(let j=17;j<=19;j++)for(let i=24;i<=26;i++)if(world.tiles[j]?.[i]!=='path')return
  const q=new T.Quaternion()
  const yAxis=new T.Vector3(0,1,0)
  const inset=(radius,h,tint)=>k.round(tint,x,1+h-.022,z,radius,.044,radius-.011,48)
  inset(1.046,.012,0x9b7656)
  inset(.926,.018,0xb69167)
  inset(.832,.022,0xe3c79d)
  const palette=[0xc69466,0xdab17c,0xe7c195,0xe7ba82,0xdca873]
  for(let j=0;j<32;j++){
    const a=tau*j/32
    k.box(j%8?palette[(j*7)%5]:0x558780,x+.96*sin(a),1.009,z+.96*cos(a),.17,.032,.144,q.setFromAxisAngle(yAxis,a))
  }
  // Two stone slivers meet along the keel of each point of the rose.
  for(let i=0;i<8;i++){
    const a=tau*i/8,len=i%2?.476:.749,w=i%2?.082:.127
    for(const s of [-1,1]){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute([0,.009,.044,s*w,0,.19,0,.005,len],3))
      g.setIndex(s>0?[0,2,1]:[0,1,2]);g.computeVertexNormals()
      k.piece(g,i%2?(s<0?0xb18854:0xf7deac):(s<0?0x396967:0x6e9991),x,1.027,z,1,1,1,q.setFromAxisAngle(yAxis,a),5)
    }
  }
  inset(.148,.041,0x815c45)
  inset(.11,.048,0xe3ae59)
}
