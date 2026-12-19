// Clock and bar values are supplied by the game. No RNG, timers or input
// callbacks here: pausing a replay at any frame gives the same pose.
const {sin,cos,PI}=Math
const sat=t=>Math.max(0,Math.min(1,t))
export function ease(t){t=sat(t);return t*t*(3-2*t)}
export const releaseMs=96
export const flightMs=power=>277+142*power
export function fishingMotion(s){
  const {phase,bar,gauge=0,held='rod'}=s
  const ms=Math.max(0,s.phaseMs??bar?.t??s.tMs??1000),t=ms/1000
  const trophy=s.holding||(phase==='caught'&&s.caughtSpecies)
  if(!trophy&&(phase==='idle'||held!=='rod'||!phase))return null
  let brace=.37,tilt=1.04,lean=.04,elbow=-.67,lift=0,flex=.029,reach=.69
  let crank=0,pull=0,roll=0,flight=1
  if(trophy){
    lift=s.holding?1:ease((ms-65)/285)
    lean=-.07*lift
    brace=.78-.72*lift
    reach=1.1
    tilt=.46
  }else if(phase==='charging'||phase==='waiting'){
    const ready=phase==='charging'?ease(ms/245):1
    const cast=phase==='charging'?0:ease(ms/215),settle=ease((ms-192)/365)
    const draw=ready*(1-cast)
    flight=phase==='charging'?0:sat((ms-releaseMs)/flightMs(gauge))
    reach=.12+draw*(1.14+.27*gauge)+.88*cast-.3*settle
    elbow=-.93-.48*draw+.46*cast-.20*settle
    tilt=.42-draw*(.89+.36*gauge)+1.03*cast-.42*settle
    brace=.43*draw+.96*cast-.58*settle
    lean=-.17*draw+.235*cast-.18*settle
    flex=.045*draw-.21*sin(PI*cast)+.092*sin(settle*PI)+.026*settle
    tilt+=.023*sin(t*2.8)*settle
  }else if(phase==='bite'){
    pull=sin(PI*sat(ms/290))
    brace=.42+.19*pull
    reach=.71+.12*pull
    tilt=1.03+.18*pull+.041*sin(t*23)
    flex=.18+.12*pull
    lean=.06+.098*pull
  }else if(phase==='fighting'){
    const delta=(bar?.fishPos??.5)-(bar?.barPos??.5)
    const strain=sat(Math.abs(delta)*2.8+.2),rate=(bar?.progress??.4)*3
    const strike=sin(PI*sat(ms/275))
    crank=sin(t*11+rate)
    pull=.48+.16*cos(t*6.4)+.15*crank+(s.reeling?.13:0)+.28*strike
    tilt=1.05-.8*pull-.28*strike+.11*strain
    flex=.18+.17*strain+.08*pull
    lean=.1-.32*pull-.16*strike
    brace=.62+.3*pull
    roll=delta*.23
    reach=.75+.29*pull
    elbow=-.68-.59*pull
  }else if(phase==='lost'){
    const recoil=sin(PI*sat(ms/342)),slump=ease((ms-185)/428)
    brace=.6+.21*slump
    tilt=.82-.74*recoil+.6*slump
    reach=.78+.19*recoil-.35*slump
    lean=-.18*recoil+.19*slump
    flex=.14*(1-ease(ms/140))
    elbow=-.9+.34*slump
  }else return null
  return {mode:'fish',brace,tilt,lean,elbow,lift,flex,reach,crank,pull,roll,flight,ms,trophy:trophy||null}
}

// Bend the actual shaft, line and guides together. Position is evaluated on
// the same curve for the tip and its attached line, including the backswing.
export function flexRod(tool,bend){
  if(!tool?.userData.lineTip)return
  const data=tool.userData
  if((data.bend??0)===bend)return
  data.bend=bend
  const reach=19.81
  function offset(y){
    const u=Math.max(0,(y-4)/reach)
    return reach*bend*u*u*.5
  }
  for(const mesh of tool.children){
    const p=mesh.geometry.attributes.position
    const rest=mesh.userData.straight??=p.array.slice()
    for(let i=0;i<p.count;i++){
      const y=rest[3*i+1]
      if(y<=4)continue
      const d=offset(y)
      p.setXYZ(i,rest[3*i],y-d*bend*(y-4)/(3*reach),rest[3*i+2]+d)
    }
    p.needsUpdate=true
  }
  data.tipBase??=data.lineTip.slice()
  const [x,y,z]=data.tipBase,d=offset(y)
  data.lineTip=[x,y-d*bend/3,z+d]
}
