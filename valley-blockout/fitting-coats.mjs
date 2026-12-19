import * as T from 'three'
import {fabric} from './angler-finish.mjs'

export const palettes={
  B:{shell:0xffb739,trim:0xffd56b,shade:0xc26b22},
  C:{shell:0xfac338,trim:0xffdf83,shade:0xd38925},
  D:{shell:0xeca334,trim:0xffc657,shade:0xaa5425},
  E:{shell:0xffbe39,trim:0xffdb6b,shade:0xd87b22},
  F:{shell:0xffc14b,trim:0xffdc84,shade:0xc8752c}
}
const ink=0x253747,teal=0x205965,cream=0xffefcb,brass=0xe7ab52,brassDark=0x9d5621
const leather=0x7a4029,saddle=0x995831,cord=0xfce3ad,wine=0x932f36
const {sin,cos,PI,min,max,abs}=Math
const mix=(a,b,t)=>a+(b-a)*t
const sides=[-1,1]

// Radii through the garment from skirt to collar, in the local frame
// of the hip joint. The final row closes inside the neck.
const patterns={
  B:[[-2.58,5.67,4.5],[-2.42,6.06,4.95],[-2.07,6.22,5.07],[-.4,6.13,5.01],
    [2.7,5.82,4.79],[5,5.91,4.87],[7.8,6.25,5.01],[9.14,5.95,4.75],[10.39,4.54,3.47],[10.83,2.72,2.96]],
  C:[[-2.19,5.41,4.37],[-2,5.89,4.8],[-1.61,6.04,4.91],[.34,5.68,4.62],
    [2.83,5.12,4.26],[4.22,5.11,4.24],[6.47,5.52,4.67],[8.16,5.71,4.38],[9.2,5.39,3.97],[10.75,2.61,2.83]],
  D:[[-2.96,6.08,4.59],[-2.81,6.46,5.01],[-2.56,6.59,5.27],[.01,6.53,5.36],
    [2.5,6.32,5.39],[5.6,6.52,5.5],[8.09,6.83,5.42],[9.51,6.08,4.91],[10.57,4.45,3.68],[10.84,2.93,3.09]],
  E:[[-1.48,4.88,3.98],[-1.18,5.58,4.5],[-.49,5.87,4.74],[.26,5.78,4.66],
    [1.33,6.17,5.09],[3.87,5.84,4.94],[5.66,5.85,5.04],[7.92,6.05,4.86],[9.15,5.58,4.37],[10.64,3.49,3.57]],
  F:[[-1.07,4.83,3.89],[-.87,5.4,4.22],[-.36,5.46,4.42],[.21,5.48,4.44],
    [1.3,5.79,4.7],[3.13,5.27,4.39],[5.42,5.38,4.45],[7.74,5.83,4.67],[9.16,5.53,4.21],[10.64,3.12,3.06]]
}

// Parametric cloth pieces have a regular grain direction even on the
// shoulder. Wrap panel normals at the centre seam on closed garments.
function cloth(k,color,type,n,m,point,wrap=false){
  const p=[],tri=[]
  if(k.master){n*=2;m*=2}
  const count=wrap?n:n+1
  for(let j=0;j<=m;j++)for(let i=0;i<count;i++){
    p.push(...point(i/n,j/m))
    if(j&&(i||wrap)){
      const d=j*count+i,c=i?d-1:d+count-1
      tri.push(c-count,d-count,c,c,d-count,d)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(tri);g.computeVertexNormals()
  k.add(g,color,type)
}

function tailor(k,id){
  const rows=patterns[id],start=rows[0][0],end=rows.at(-1)[0]
  const {shell,shade,trim}=palettes[id]
  // The angular coordinate starts on the zip and increases to wearer left.
  // Cut every flap and pocket in the same coordinates as its underlying
  // shell, so gussets remain attached where the waist curves in.
  function surface(a,h,d=0){
    const y=min(end,max(start,h))
    let n=1
    while(n<rows.length-1&&rows[n][0]<y)n++
    const [y0,x0,z0]=rows[n-1],[y1,x1,z1]=rows[n]
    const t=(y-y0)/(y1-y0)
    const fold=.124*sin(6*a+.42*h)+.047*sin(11*a-.75*h)+.063*cos(4*a-1.13*h)
    const gather=fold*(.64+.36*abs(sin(a)))+.17*sin(a*3+h*2.55)*max(0,1-abs(y-1.21)/1.3)
    return [(mix(x0,x1,t)+gather+d)*sin(a),h,(mix(z0,z1,t)+gather+d)*cos(a)]
  }
  // Hem and storm bands follow the gathers in the main shell.
  function shellLoop(color,lo,hi,r=.072,type=fabric.shell){
    cloth(k,color,type,40,max(3,Math.ceil(hi-lo)*2),(u,v)=>{
      const a=u*2*PI,h=mix(lo,hi,v)
      return surface(a,h,r+.043*sin(PI*v))
    },true)
  }
  const levels=[start]
  for(let j=1;j<rows.length;j++){
    const low=rows[j-1][0],high=rows[j][0],steps=Math.ceil((high-low)/.61)
    for(let i=1;i<=steps;i++)levels.push(mix(low,high,i/steps))
  }
  const last=levels.length-1
  cloth(k,shell,fabric.shell,40,last,(u,v)=>{
    const t=v*last,i=min(last-1,Math.floor(t))
    return surface(2*PI*u,mix(levels[i],levels[i+1],t-i))
  },true)
  // A turned underside and a darker lining at the lower edge.
  cloth(k,shade,fabric.shell,40,3,(u,v)=>{
    const [x,,z]=surface(2*PI*u,start)
    return [x*(.58+.42*v),start+.26*(1-v)-.09*sin(v*PI),z*(.58+.42*v)]
  },true)
  shellLoop(shade,start+.01,start+.28)
  shellLoop(trim,start+.29,start+.42,.073)
  function patch(color,centre,half,lo,hi,r=.15,type=fabric.shell,puff=.07){
    // Curved corners, a small amount of ease and turned margins.
    const width=typeof half==='number'?half:.55
    const n=max(5,Math.ceil(width*16)),m=max(4,Math.ceil((hi-lo)*2.5))
    function panel(u,v,depth=1){
      const h=mix(lo,hi,v),x=2*u-1
      const cut=(typeof half==='function'?half(v):half)*(1-.077*(2*v-1)**8)
      const a=(typeof centre==='function'?centre(v):centre)+x*cut
      const roll=.032*(x**8+(2*v-1)**8)
      return surface(a,h,mix(-.073,r-roll+puff*(1-x*x)*sin(v*PI),depth))
    }
    cloth(k,color,type,n,m,panel)
    // Turn raised hems into the body. Matching the panel's boundary
    // vertices exactly keeps even the thick creel closed in profile.
    if(r>=.15)cloth(k,color,type,2*(n+m),1,(u,v)=>{
      const t=u*2*(n+m)
      if(t<n)return panel(t/n,0,v)
      if(t<n+m)return panel(1,(t-n)/m,v)
      if(t<2*n+m)return panel((2*n+m-t)/n,1,v)
      return panel(0,(2*(n+m)-t)/m,v)
    },true)
  }
  function tape(color,r,pts,type=fabric.shell){
    k.type(type)
    k.seam(color,r,pts.map(p=>surface(...p)))
  }
  function snap(a,h,r=.34,d=.19,tint=brass){
    const bead=(c,offset,w,thick,type)=>{
      const g=new T.SphereGeometry(1,k.master?20:12,k.master?14:8)
      g.scale(w,w,thick).rotateY(a).translate(...surface(a,h,offset))
      k.add(g,c,type)
    }
    bead(brassDark,d,r*1.16,.128,fabric.boot)
    bead(tint,d+.06,r,.174,fabric.metal)
  }
  function zipper(lo,hi,c){
    patch(c,0,.047,lo,hi,.105,fabric.denim,.01)
    tape(0xe9c585,.077,Array.from({length:11},(_,i)=>[0,mix(lo,hi,i/10),.148]),fabric.metal)
    snap(0,hi-.36,.251,.22,c)
    k.type(fabric.metal)
    k.oval(brass,...surface(.017,hi-.8,.42),.175,.43,.112,.12)
  }
  return {surface,patch,tape,snap,zipper,shellLoop,shell,shade,trim,start}
}

function duffle(k,s){
  const {patch,shade,trim,tape,snap,surface}=s
  // Underlap, storm placket and three loops of tarred cord.
  patch(shade,0,.157,-2.26,9.82,.093)
  patch(trim,.02,.133,-2.16,9.88,.18)
  for(const h of [2.08,4.94,7.89]){
    for(const side of sides){
      patch(leather,.369*side,.083,h-.37,h+.37,.182,fabric.boot)
      tape(cord,.127,[[side*.34,h+.151,.259],[side*.148,h+.194,.391],
        [side*.004,h+.061,.49],[side*.144,h-.165,.391],[side*.342,h-.121,.253]],fabric.knit)
    }
    k.type(fabric.boot)
    k.oval(0x593826,...surface(-.062,h,.577),.275,.693,.22,-.29)
    k.oval(saddle,...surface(-.088,h-.477,.633),.201,.19,.162)
  }
  for(const side of sides){
    const a=side*.774
    patch(shade,a,.274,-1.26,2.92,.105)
    patch(0xf4a42e,a,.253,-1.12,2.84,.192,fabric.shell,.185)
    patch(trim,a,.274,1.99,3.21,.342)
    snap(a,2.39,.19,.44)
  }
  // Folded storm hood tucked under the knitted collar.
  k.type(fabric.shell)
  k.oval(shade,0,7.3,-4.04,4.53,3.58,2.02)
  k.oval(s.shell,0,7.69,-4.43,4.49,3.53,2.04)
  k.oval(0xad5f23,0,9.58,-4.99,3.62,1.42,1.51)
  k.seam(trim,.386,[[-4.3,10.23,-2.83],[-4.06,9.72,-4.91],[-2.73,8.58,-6.21],
    [0,7.51,-6.45],[2.73,8.58,-6.21],[4.06,9.72,-4.91],[4.3,10.23,-2.83]])
  k.seam(shade,.06,[[0,7.41,-6.47],[0,6.38,-6.35],[0,5.25,-5.9],[0,4.4,-5.2]])
  for(const side of sides){
    const a=side*.774
    tape(trim,.053,[[a-.165,-.82,.287],[a,-.89,.33],[a+.165,-.82,.287]])
    tape(shade,.056,[[PI+side*.71,-2.17,.086],[PI+side*.655,1.19,.077],
      [PI+side*.684,3.13,.096],[PI+side*.847,6.83,.091]])
  }
  k.type(fabric.knit)
  k.form(ink,[[9,3.84,3.9],[9.42,5.07,4.57],[10.69,4.92,4.53],[11.38,3.93,3.84]])
  k.form(teal,[[9.68,4.89,4.51],[10.01,5.09,4.74],[11.04,4.86,4.48],[11.82,3.96,3.98]],.018)
  k.form(cream,[[10.53,5.01,4.71],[10.81,5.01,4.64]],.014)
}

// A split-length cape rests over the shoulder line. Its lower edge is
// shorter over the arms and extends behind to shed water away from the waist.
function mariner(k,s){
  const {patch,shade,shell,trim,snap}=s
  s.shellLoop(ink,-1.92,-.84)
  s.shellLoop(cream,-.78,-.53)
  s.zipper(-1.99,7.25,ink)
  for(const side of sides){
    const a=side*.67
    patch(shade,a,.23,.09,3.72,.124)
    patch(shell,a,.205,.25,3.65,.206)
    patch(teal,a,.218,2.81,3.78,.271,fabric.denim)
    snap(a,3.13,.221,.37)
  }
  function gore(a,v,outer){
    const back=(1-cos(a))*.5
    const shoulder=sin(a)**2
    const skirt=5.62-1.03*back+1.68*shoulder+2.76*shoulder*(1-shoulder)+.099*cos(5*a+.37)
    const r=(1-v)**.64
    const drape=.197*cos(a*9)*r+.082*sin(5*a+.73)
    // Ease the side gores over the round sleeve heads. The front and
    // back hang closer, keeping the braid and button line uncovered.
    const sleeve=5.54*(1-v)**.267+.243*sin(v*PI)
    const x=3.59+mix(4.47*r+.57*sin(v*PI),sleeve,Math.sqrt(shoulder))+drape*.73+outer
    const z=3.48+2.29*r+.31*sin(v*PI)+1.71*shoulder*r+drape+outer
    return [x*sin(a),mix(skirt,10.63,v),z*cos(a)-back*.247]
  }
  for(const [c,lo,hi,d] of [[ink,0,.061,.034],[cream,.061,.168,.034],[shell,.168,1,.034]])
    cloth(k,c,fabric.shell,60,max(2,Math.ceil((hi-lo)*11)),(u,v)=>gore(u*2*PI,mix(lo,hi,v),d),true)
  cloth(k,shade,fabric.shell,60,2,(u,v)=>gore(u*2*PI,0,mix(-1.64,.034,v)),true)
  k.type(fabric.knit)
  k.form(teal,[[9.61,3.86,3.83],[9.93,4.95,4.56],[11.28,4.41,4.11],[11.82,3.2,3.47]])
  k.type(fabric.shell)
  k.seam(trim,.147,[gore(0,.16,.127),gore(0,.38,.127),gore(0,.65,.127),gore(0,.92,.13)])
  for(const side of sides){
    const path=[.17,.26,.38,.53,.69,.83,.94,.986].map(v=>gore(side*(2.03+.18*v),v,.066))
    k.seam(0xdc9328,.058,path)
  }
  for(const y of [.29,.67]){
    const [x,h,z]=gore(0,y,.164)
    k.type(fabric.metal)
    k.oval(brassDark,x,h,z,.324,.324,.13)
    k.oval(brass,x,h,z+.13,.285,.285,.134)
  }
}

function skipper(k,s){
  const {patch,tape,trim,shell,shade,snap}=s
  // Offset closure, overlapping lapels and a double rank of domed buttons.
  patch(shade,.063,.54,-2.69,9.19,.086)
  patch(shell,.05,.522,-2.58,9.38,.174)
  tape(trim,.081,[[.552,-2.54,.2],[.564,.12,.22],[.565,3.42,.23],[.562,7.55,.216]])
  for(const side of sides){
    const lapel=v=>side*(.22+.492*v)
    patch(shade,lapel,v=>.044+.294*v,5.63,9.51,.202)
    patch(trim,lapel,v=>.026+.28*v,5.95,9.64,.294)
    for(const h of [-.29,2.65,5.59])snap(side*(.34+h*.015),h,.395,.306)
    const a=side*.849
    tape(shade,.222,[[a-.119*side,-1.43,.103],[a,.202,.162],[a+.057*side,1.24,.157],[a+.13*side,2.33,.14]])
    tape(trim,.125,[[a-.093*side,-1.43,.24],[a+.03*side,.202,.266],[a+.092*side,1.24,.248],[a+.159*side,2.33,.225]])
  }
  patch(shade,PI,.915,4.69,5.02,.133)
  patch(trim,PI,.906,4.94,5.22,.168)
  patch(shade,PI,.723,-.32,.76,.136)
  patch(shell,PI,.711,-.183,.702,.214)
  for(const side of sides)snap(PI+side*.6,.218,.268,.273)
  // A short end of the scarf falls behind the right shoulder.
  const tail=v=>PI+.53-.23*v
  patch(wine,tail,.198,5.91,10.19,.314,fabric.knit,.25)
  patch(0xd48258,.505+PI,.198,6.41,6.62,.472,fabric.knit)
  k.type(fabric.knit)
  k.form(0x632531,[[8.96,4.33,4.07],[9.31,5.39,5.09],[10.7,5.41,5.02],[11.2,4.53,4.39]])
  k.form(wine,[[9.41,5.05,4.89],[9.66,5.61,5.24],[10.29,5.58,5.38],
    [10.72,5.19,4.91],[11.54,4.81,4.75],[11.88,4.08,4.1]],.012)
  k.seam(0xb6453c,.222,[[-5.21,10.48,1.21],[-4.27,10.56,3.23],[-2.21,10.72,4.66],
    [.16,10.98,4.92],[2.49,11.32,4.23],[4.39,11.47,2.31]])
}

function anorak(k,s){
  const {patch,tape,snap,surface,shade,trim,shell}=s
  const pine=0x274d47,fern=0x43645a
  s.shellLoop(pine,-1.19,-.35,.087,fabric.knit)
  s.zipper(5.11,10.39,pine)
  k.type(fabric.shell)
  k.form(shell,[[9.48,4.87,4.02],[9.96,5.13,4.72],[10.98,5.18,4.87],[11.48,4.88,4.49]])
  k.form(trim,[[10.21,5.12,4.78],[10.49,5.08,4.76]])
  k.type(fabric.knit)
  k.form(pine,[[11.17,5.04,4.58],[11.57,5.07,4.62],[12.22,4.76,4.32],[12.55,4.07,3.6]])
  // Sloping hand openings and expandable kangaroo pocket, overhung flap.
  patch(shade,0,v=>.919-.354*v,.354,5.09,.176)
  patch(0xf7a52d,0,v=>.884-.341*v,.548,4.91,.296,fabric.shell,.51)
  for(const side of sides){
    // Bind both hand openings through the gathered section. Sampling
    // below the lip keeps the seam attached as the pocket rounds out.
    const edge=[.83,1.08,1.33,1.74,2.23,2.94,3.64]
    tape(trim,.113,edge.map(h=>[side*(.842-.077*(h-.55)),h,.335]))
    tape(shade,.091,edge.map(h=>[side*(.898-.077*(h-.55)),h,.206]))
  }
  patch(shade,0,.648,3.35,5.27,.723)
  patch(trim,0,.636,3.52,5.24,.812,fabric.shell,.162)
  patch(pine,0,.165,3.79,4.91,.984,fabric.denim)
  tape(cream,.08,[[-.103,4.06,1.035],[.013,4.61,1.073],[.105,4.09,1.033]],fabric.knit)
  for(const side of sides){
    const a=side*.432,h=side===1?6.92:6.31
    snap(side*.482,4.26,.226,.976,pine)
    snap(a,9.56,.292,.57,pine)
    tape(cord,.132,[[a,9.63,.59],[a*.936,8.95,.536],[a*.864,h+.999,.67],[a*.91,h,.75]],fabric.knit)
    k.type(fabric.boot)
    k.oval(pine,...surface(a*.91,h,.75),.222,.371,.218)
  }
  patch(fern,PI,1.024,6.27,6.83,.145,fabric.denim)
  patch(trim,PI,1.035,6.75,7.07,.224)
  for(const side of sides){
    const a=PI+side*.486
    tape(shade,.082,[[a,.173,.076],[a+.041*side,2.51,.077],[a+.108*side,6.21,.083]])
  }
}

function tackle(k,s){
  const {patch,snap,tape}=s
  s.zipper(-.83,10.14,teal)
  k.type(fabric.knit)
  k.form(ink,[[9.32,4.71,4.01],[9.76,4.91,4.42],[10.48,4.45,4.08],[11.57,3.59,3.69]],.014)
  k.form(0xd75139,[[10.54,4.49,4.19],[11.12,4.17,3.91]])
  s.shellLoop(teal,.937,2.14,.172,fabric.denim)
  s.shellLoop(ink,.984,1.27,.221,fabric.denim)
  // Both sides of the webbing meet at the back under a leather keeper.
  for(const side of sides){
    const strap=v=>side*(.411+.441*v+.046*sin(v*PI))
    const back=v=>PI+side*(.652-1.293*v)
    for(const path of [strap,back]){
      patch(ink,path,.152,1.78,10.14,.166,fabric.denim)
      patch(teal,path,.113,1.83,10.09,.232,fabric.denim)
    }
    const a=strap(.513)
    patch(brass,a,.152,5.41,6.36,.321,fabric.metal)
    patch(ink,a,.108,5.60,6.16,.384,fabric.denim)
    patch(teal,a,.099,5.75,6.08,.427,fabric.denim)
  }
  patch(leather,PI,.2,4.72,7.16,.356,fabric.boot)
  snap(PI,5.94,.295,.473)
  patch(brass,.112,.206,.832,2.22,.296,fabric.metal)
  patch(ink,.112,.16,1.02,2.013,.342,fabric.boot)
  tape(brass,.084,[[.305,1.5,.368],[.218,1.5,.463],[.117,1.5,.454]],fabric.metal)
  // Canvas creel with a leather gusset and a buttoned strap.
  const a=-.597
  patch(leather,a,.478,.011,4.25,.463,fabric.boot,.477)
  patch(0xc5864d,a,.442,.132,4.12,.669,fabric.denim,.444)
  patch(saddle,a,.478,2.31,4.27,1.094,fabric.boot,.158)
  patch(0xf6d39c,a,.467,2.51,4.32,1.184,fabric.denim,.191)
  patch(leather,a,.088,1.62,4.33,1.453,fabric.boot,.048)
  snap(a,1.974,.308,1.52)
  for(const side of sides){
    tape(0xc88748,.047,[[a+.122*side,2.71,1.259],[a+.242*side,2.72,1.262],[a+.386*side,2.76,1.228]],fabric.denim)
  }
  // Split ring and a painted red float hanging from the other strap.
  tape(brass,.096,[[.54,4.37,.268],[.441,4.03,.427],[.46,3.29,.46],[.594,3.13,.464],
    [.671,3.67,.431],[.647,4.18,.39],[.54,4.37,.268]],fabric.metal)
  patch(saddle,.56,.068,4.16,4.92,.316,fabric.boot)
  snap(.56,4.71,.114,.391)
  k.type(fabric.shell)
  k.oval(0xd95135,...s.surface(.538,2.715,.547),.391,.557,.298,.12)
  k.oval(cream,...s.surface(.535,2.58,.558),.398,.111,.307,.12)
}

const styles={B:duffle,C:mariner,D:skipper,E:anorak,F:tackle}
export function fitCoat(k,id){
  k.type(fabric.denim)
  k.form(0x414e74,[[-3.26,3.88,2.89],[-2.44,4.84,3.38],[-1.21,4.99,3.78],[.8,4.88,3.91]])
  styles[id](k,tailor(k,id))
  k.type(fabric.matte)
}
