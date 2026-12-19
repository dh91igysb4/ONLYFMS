// Head-local millinery. The brim and crown use the same head block, with
// separate undersides and rolled edges so the silhouette holds at eye level.
import * as T from 'three'
import {fabric} from './angler-finish.mjs'
const {sin,cos,PI,max,min,pow}=Math,tau=PI*2
const {shell,knit,denim,metal,boot}=fabric
const cream=0xffe5b7,brass=0xe1a74c,teal=0x174f56
const lerp=(x,y,t)=>x+(y-x)*t
const blend=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t))

// A closed hoop has only one copy of each vertex at the join. The normals
// also cross it, avoiding a hard vertical line down the middle of a cap.
function surface(k,col,finish,n,m,point,reverse=false,loop=true){
  const count=loop?n:n+1,vertices=[],index=[],knots=new Map(),grid=[]
  // Collapse the crown apex and the points of the embroidered sails.
  // One pole keeps the surrounding normals continuous and faces nonzero.
  const tri=(i,j,l)=>{
    const a=grid[i],b=grid[j],c=grid[l]
    if(a!==b&&b!==c&&c!==a)index.push(a,b,c)
  }
  for(let j=0;j<=m;j++){
    for(let i=0;i<count;i++){
      const p=point(loop?tau*i/n:i/n,j/m,j)
      const key=p.map(x=>Math.round(x*1e5)).join(',')
      if(!knots.has(key)){
        knots.set(key,vertices.length/3)
        vertices.push(...p)
      }
      grid.push(knots.get(key))
    }
    if(j)for(let i=0;i<n;i++){
      const a=j*count+i,b=j*count+(i+1)%count
      if(reverse){tri(a-count,a,b-count);tri(b-count,a,b)}
      else{tri(a-count,b-count,a);tri(b-count,b,a)}
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(index);g.computeVertexNormals()
  k.add(g,col,finish)
}
function hoop(k,c,finish,rows,shape,n=k.master?72:40){
  surface(k,c,finish,n,rows.length-1,(a,t,j)=>shape(a,...rows[j]))
}
// A low-poly piping tool for narrow edge rolls, rail stitching and cords.
function cord(k,c,f,r,n,path,closed=false){
  const points=Array.from({length:n+Number(!closed)},(_,i)=>new T.Vector3(...path(i/n)))
  const spline=new T.CatmullRomCurve3(points,closed)
  k.add(new T.TubeGeometry(spline,n*(k.master?3:1),r,k.master?9:6,closed),c,f)
}
function watchCap(k){
  // Wider ribs on the turned brim and finer ones converging at the crown.
  const block=(a,y,x,z,shift,wave,roll=0)=>{
    const r=1+wave*cos(a*24+.084*y)+.006*sin(a*5+y*.64)
    return [r*x*sin(a)+roll,y+(.31*cos(a)-.17*sin(a))*min(1,x*.3),z*r*cos(a)+shift]
  }
  const n=k.master?144:96
  hoop(k,0x216a71,knit,[
    [7.54,5.85,5.9,-.14,.01],[8.44,6.56,6.47,-.2,.016],
    [9.88,6.35,6.27,-.32,.019],[11.22,5.86,5.75,-.58,.021,.08],
    [12.42,4.85,4.8,-.93,.023,.19],[13.26,3.55,3.51,-1.32,.028,.36],
    [13.75,2.08,1.99,-1.66,.036,.59],[13.86,.82,.73,-1.81,.03,.66],
    [13.79,0,0,-1.84,0,.67]],block,n)
  hoop(k,0x134c59,knit,[
    [6.87,4.75,4.73,-.12,0],[6.63,5.64,5.6,-.12,0],[6.7,6.33,6.24,-.12,.009],
    [6.91,6.76,6.68,-.12,.012],[7.32,6.91,6.81,-.12,.014],
    [8.78,6.92,6.82,-.12,.014],[9.17,6.75,6.65,-.12,.013],
    [9.37,6.42,6.34,-.12,.012],[9.32,6.19,6.1,-.12,.008]],block,n)
  cord(k,0x2c7780,knit,.069,56,t=>block(t*tau,7.12,6.92,6.82,-.12,.007),true)
  // A small sailcloth label follows the curve of the cuff.
  const label=(u,v,depth=0)=>{
    const a=-.405+.44*(u-.5)
    return [(7.085+depth)*sin(a),8.03+1.9*(v-.5)+.31*cos(a)-.17*sin(a),(6.98+depth)*cos(a)-.12]
  }
  surface(k,cream,denim,12,3,(u,v)=>label(u,v),false,false)
  const hem=[[0,0],[1,0],[1,1],[0,1],[0,0]]
  const edge=[[.04,.065],[.96,.065],[.96,.935],[.04,.935],[.04,.065]]
  for(let j=0;j<4;j++){
    surface(k,0xd8b883,denim,j%2?3:12,1,(u,v)=>
      label(...blend(hem[j],hem[j+1],u),.38*(v-1)),false,false)
    const n=j%2?4:7
    for(let i=0;i<n;i++){
      const p=t=>label(...blend(edge[j],edge[j+1],(i+t)/n),.025)
      cord(k,0xb89055,denim,.027,2,t=>p(.19+t*.62))
    }
  }
  surface(k,teal,denim,10,2,(u,v)=>label(.337+.504*u,.51+.45*(v-.5)*pow(sin(PI*u),.73),.054),false,false)
  surface(k,teal,denim,3,2,(u,v)=>label(.161+.22*u,.51+.411*(v-.5)*(1-u),.066),false,false)
  k.type(denim)
  k.oval(cream,...label(.68,.555,.093),.077,.083,.077)
}
function souWester(k){
  // The back skirt drops almost to the neck. The front curls upward at
  // the corners, with the binding following both asymmetrical lobes.
  const block=(a,y,r,z)=>[(r+.06*cos(a*5)*min(1,r*.35))*sin(a),y+.39*cos(a)*min(1,r*.35),r*.99*cos(a)+z]
  hoop(k,0xffb02d,shell,[[7.24,4.72,-.1],[7.03,5.92,-.1],[7.21,6.54,-.1],[8.7,6.41,-.17],
    [10.48,6.02,-.34],[11.36,5.57,-.41],[11.94,4.87,-.5],
    [12.26,3.83,-.6],[12.43,1.94,-.61],[12.47,0,-.61]],block)
  const skirt=(a,u,h=0)=>{
    const back=.5-.5*cos(a),r=6.4+u*(2.43+1.76*back**2)
    return [sin(a)*r,7.52+.53*cos(a)-(.57+3.64*back**2)*u-.45*u*u+
      (.47*sin(a*2+.54)+.183*sin(a*4+.39))*u+.31*u**5+h,cos(a)*r-.12]
  }
  const n=k.master?94:52
  surface(k,0xae5b20,shell,n,6,(a,u)=>skirt(a,u,-.195))
  surface(k,0xffbd42,shell,n,7,(a,u)=>skirt(a,u),true)
  cord(k,0xe68924,shell,.146,n,t=>skirt(t*tau,1,-.084),true)
  cord(k,0xffdb77,shell,.049,n,t=>skirt(t*tau,.872,.009),true)
  hoop(k,teal,denim,[[7.58,6.52,-.1],[7.77,6.72,-.1],[8.8,6.55,-.17],
    [8.96,6.33,-.2]],block)
  cord(k,0x4a8889,denim,.053,40,t=>block(t*tau,8.66,6.58,-.15),true)
  for(const a of [0,PI/2,PI,3*PI/2]){
    const rows=[[8.96,6.41,-.17],[10.48,6.02,-.34],[11.36,5.57,-.41],
      [11.94,4.87,-.5],[12.26,3.83,-.6],[12.43,1.94,-.61],[12.47,0,-.61]]
    k.type(shell)
    k.seam(0xe79827,.048,rows.map(row=>block(a,...row)))
  }
  k.type(metal)
  k.oval(brass,-5.42,8.49,3.61,.4,.41,.42)
  k.oval(0x5f452a,-5.6,8.52,3.85,.17,.171,.18)
}
// A curved bill carved from the front half of the block. Derivatives
// flatten at both sides as the two welt layers tuck into the band.
function visor(k,sport){
  const paint=sport?0xc65337:0x213341,edge=sport?0x8e3529:0x172633
  const f=sport?denim:boot
  const bill=(t,u,h=0)=>{
    const a=(t-.5)*2.18,b=cos(a),s=sin(a)
    const reach=pow(max(0,sin(t*PI)),.46)
    // The skipper's shorter, flatter peak gives the raised game camera a
    // sightline to his brows. The cap still has a distinct curved shadow.
    const z=6.19*b-.096+u*(sport?3.75:2.4)*reach
    const x=6.34*s+u*.51*sin(2*a)*(.36+.64*reach)
    const y=(sport?7.96:7.82)-(sport?.89:.67)*s*s-(sport?.43:.36)*u*reach
      -(sport?.56:.18)*s*s*u-(sport?.18:.11)*sin(PI*u)+h
    return [x,y,z]
  }
  const n=k.master?56:30
  surface(k,edge,f,n,5,(t,u)=>bill(t,u,-.236),false,false)
  surface(k,paint,f,n,5,(t,u)=>bill(t,u),true,false)
  for(const end of [0,1])
    surface(k,edge,f,5,1,(u,v)=>bill(end,u,.236*(v-1)),!!end,false)
  cord(k,edge,f,.144,n,t=>bill(t,1,-.103))
  cord(k,sport?0xee9978:0x48575d,f,.041,n,t=>bill(t,.871,.019))
  if(sport)cord(k,0xe38866,f,.033,n,t=>bill(t,.758,.018))
}
function skipper(k){
  const navy=0x203447,marine=0x324f66
  const block=(a,y,r,z,tilt=0)=>[r*sin(a),y+tilt*cos(a),r*.986*cos(a)+z]
  hoop(k,navy,denim,[[7.16,4.71,-.12,.32],[6.94,5.87,-.12,.32],[7.05,6.37,-.12,.34],[7.33,6.65,-.12,.36],
    [8.92,6.61,-.11,.51],[9.12,6.43,-.09,.56]],block)
  hoop(k,marine,denim,[[8.58,6.35,-.08,.53],[8.84,6.92,.05,.68],[9.61,7.32,.27,.92],
    [10.81,7.62,.47,1.17],[11.41,7.37,.52,1.21],[11.65,7.06,.52,1.22],
    [11.78,5.78,.44,1.04],[11.91,3.24,.35,.49],[11.96,0,.34,0]],block)
  cord(k,navy,denim,.109,52,t=>block(t*tau,11.52,7.31,.52,1.21),true)
  visor(k,false)
  const rope=t=>{
    const a=(t-.5)*2.5
    return [6.77*sin(a),8.12+.41*sin(a)**2,6.69*cos(a)-.04]
  }
  for(let i=0;i<2;i++){
    cord(k,i?0xe5ad50:0xffda79,metal,.119,64,t=>{
      const [x,y,z]=rope(t),a=32*PI*t+i*PI,b=(t-.5)*2.5
      return [x+.09*sin(b)*cos(a),y+.09*sin(a),z+.09*cos(b)*cos(a)]
    })
  }
  k.type(metal)
  for(const side of [0,1])k.oval(brass,...rope(side),.392,.419,.394)
  // The insignia sits on an angled stiffener following the crown's pitch.
  const p=(x,y)=>[x,10.65+y,7.52+.458*y-.071*x*x]
  k.type(denim)
  k.add(new T.SphereGeometry(1,22,14).scale(1.47,1.52,.29).rotateX(.431).translate(0,10.65,7.19),navy,denim)
  const stitch=(color,width,points)=>k.seam(color,width,points.map(u=>p(...u)))
  k.type(metal)
  cord(k,brass,metal,.089,26,t=>p(.265*cos(t*tau),.699+.245*sin(t*tau)),true)
  stitch(0xf9ca63,.108,[[0,.449],[0,-.23],[0,-.875]])
  stitch(0xffd77d,.101,[[-.52,.198],[0,.198],[.52,.198]])
  stitch(0xe5a241,.138,[[-.927,-.28],[-.62,-.703],[0,-.866],[.62,-.703],[.927,-.28]])
}
function baseball(k){
  const red=0xb74b34,thread=0xe4875b
  const rows=[[6.95,6.09],[7.13,6.43],[7.52,6.59],[8.81,6.45],[10.21,6.04],
    [11.41,5.25],[12.25,4.14],[12.83,2.81],[13.13,1.29],[13.17,0]]
  const panel=(a,y,r)=>{
    const back=pow(max(0,-cos(a)),22)
    const opening=back*max(0,(10.6-y)/3.65)
    const dome=r*(1-.009*cos(a*6))
    return [dome*sin(a),y+.536*cos(a)*min(1,r*.26)+opening*2.76,
      dome*cos(a)-.176-.123*max(0,y-9.6)]
  }
  hoop(k,red,denim,[[7.21,4.56],...rows],panel,k.master?78:48)
  const n=k.master?90:60
  cord(k,0x823028,denim,.114,n,t=>panel(t*tau,7.2,6.49),true)
  for(let i=0;i<6;i++){
    const a=i*tau/6
    k.type(denim)
    k.seam(0x963826,.084,rows.slice(2).map(([y,r])=>panel(a,y,r+.074)))
    if(i!==0&&i!==5){
      k.type(metal)
      k.oval(0x72322c,...panel(a+PI/6,11.5,5.24),.171,.171,.171)
    }
  }
  k.type(denim)
  k.oval(red,0,13.22,-.612,.526,.287,.526)
  visor(k,true)
  // A sewn pennant. Its coordinates follow the convex front panels.
  const point=(x,y)=>[x,10.11+y,6.16-.408*y-.082*x*x-.091*y*y]
  surface(k,cream,denim,7,6,(u,v)=>point(.093+u*(1-v)*1.14,-.4+v*1.52),false,false)
  surface(k,0xffc35a,denim,6,5,(u,v)=>point(-1.09*(1-u)*(1-v)-.14,-.4+v*1.14),false,false)
  k.seam(cream,.106,[[-1.366,-.65],[-.888,-.914],[.75,-.928],[1.31,-.627]].map(x=>point(...x)))
  k.seam(thread,.144,[[-2.38,6.67,-5.99],[0,6.58,-6.45],[2.38,6.67,-5.99]])
}
function rainShell(k){
  // From face to nape, each ring describes its horizontal radius, brow
  // height, lower edge, depth and projection at the brow and jaw.
  const rows=[
    [5.68,8.67,-1.04,3.76,3.53,1.49],
    [5.98,9.03,-1.28,3.61,3.72,1.55],
    [6.36,9.56,-1.52,3.28,3.37,1.54],
    [6.87,10.43,-2.06,2.42,2.79,1.09],
    [7.14,11.42,-2.71,1.17,2.08,.93],
    [7.23,11.98,-3.55,-.37,1.2,.87],
    [7.08,12.23,-4.46,-2.09,.57,.54],
    [6.58,12.04,-5.14,-3.72,-.08,.16],
    [5.8,11.43,-5.53,-5.21,-.36,-.08],
    [4.71,10.27,-5.37,-6.52,-.44,-.23],
    [3.13,8.55,-4.18,-7.32,-.29,-.24],
    [1.52,6.36,-1.21,-7.87,-.13,-.14],
    [0,4,4,-8,0,0]
  ]
  function ring(a,j){
    const [x,top,low,z,rise,fall]=rows[j]
    const s=sin(a),c=cos(a),b=max(0,-c),t=max(0,c)
    const wrinkle=(.17*sin(7*a-.4*j)+.09*sin(10*a+.7*j))*(j===0?.22:1)
    const w=wrinkle*min(x,1)
    return [s*(x*(1+.049*c*c-.115*b**3)+w),
      4+c*(c>0?top-4:4-low)+w*c,z+(rise*t*t+fall*b*b)+.44*w]
  }
  const n=k.master?96:56
  surface(k,0xffbe39,shell,n,rows.length-1,(a,t,j)=>ring(a,j))
  surface(k,0x70432e,denim,n,9,(a,t,j)=>{
    const [x,y,z]=ring(a,j)
    return [.969*x,4+.973*(y-4),z-.169]
  },true)
  // A tucked fleece facing bridges the round opening to the temples,
  // hairline and jaw. It stays behind the frames when the head turns.
  surface(k,0x302635,knit,n,5,(a,u)=>{
    const c=cos(a),p=ring(a,0)
    const back=[sin(a)*4.27,4+c*(c>0?3.02:3.45),
      1.76+3.19*max(0,c)**2+1.12*max(0,-c)**2]
    const [x,y,z]=blend(p,back,u)
    return [x,y,z-.27*sin(u*PI)]
  },true)
  cord(k,0xbd641d,shell,.36,n,u=>ring(u*tau,0),true)
  cord(k,0xffd665,shell,.31,n,u=>ring(u*tau,1),true)
  cord(k,0xe59a25,shell,.084,n,u=>ring(u*tau,2),true)
  k.type(shell)
  for(const s of [-1,1]){
    // Sealed side panels continue over the crown and down to the back.
    // The drawcords are attached to the jacket, below this rolled lip.
    k.seam(0xe5a035,.074,rows.slice(2,12).map((r,j)=>ring(s*.49,j+2)))
  }
}

const makers={B:watchCap,C:souWester,D:skipper,E:rainShell,F:baseball}
export function fitHat(k,id){
  makers[id](k)
}
