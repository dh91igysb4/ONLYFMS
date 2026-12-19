import * as T from 'three'
import {RECIPES} from '../src/games/fishing/farm/data.ts'
import {joinery} from './architecture.mjs'
import {oval,produce} from './farm-plants.mjs'

const {PI,sin,cos}=Math,tau=2*PI
const brass=0xc48336,cream=0xffedc7,wood=0x965331,iron=0x35435b
const forward=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2)
const roll=r=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),r)

// All fifteen outputs also fit a single serving board. The same model can be
// carried from the board to the player's hand without including its pedestal.
export function serving(k,id,x,y,z){
  const {turned}=joinery(k)
  const form=(c,points)=>turned(c,x,y,z,points,14)
  const color={pickle:0x9fb742,sauce:0xd94124,yogurt:0xf4a6ad,soup:0xffce71,stew:0xdf6a28,porkStew:0x9c4124}[id]
  if(RECIPES[id]?.feed){
    form(0xdeae68,[[0,0],[.198,.009],[.227,.114],[.201,.298],[.174,.344],[.223,.383],[.187,.383],[0,.3]])
    form(({cowFeed:0x598747,pigFeed:0x4385ad,chickenFeed:0xdf592d})[id],[[.23,.121],[.221,.207],[.214,.232]])
    for(let j=0;j<9;j++)k.leaf(0xffc947,x+.13*cos(j*2.41),y+.366+.041*cos(j),z+.127*sin(j*2.41),.049,.043,.051)
  }else if(id==='bread'){
    oval(k,0xd57729,x,y+.134,z,.297,.16,.19)
    for(let j=-1;j<=1;j++)oval(k,0xffcb72,x+j*.124,y+.243-.019*Math.abs(j),z+.065,.031,.048,.111,roll(-.393))
  }else if(['pie','tart','gratin'].includes(id)){
    form(id==='gratin'?iron:0xb86029,[[0,0],[.198,0],[.255,.144],[.218,.167],[0,.133]])
    form(id==='pie'?0xe78121:cream,[[.216,.15],[0,.165]])
    for(let j=0;j<5;j++){
      if(id==='tart')produce(k,'berry',x+.134*sin(j*tau/5),y+.215,z+.134*cos(j*tau/5),.067)
      else k.box(id==='pie'?0xffc959:0xe6a833,x+.078*(j-2),y+.164,z,.039,.027,.379-.061*Math.abs(j-2))
    }
  }else if(['pickle','sauce','yogurt'].includes(id)){
    form(color,[[0,0],[.169,.016],[.171,.273],[.133,.323],[0,.351]])
    form(cream,[[.173,.095],[.173,.196]])
    form(id==='yogurt'?0xb73248:brass,[[.154,.309],[.163,.364],[0,.364]])
    oval(k,color,x,y+.143,z+.17,.05,.045,.019)
  }else if(id==='cheese'){
    form(0xffb326,[[0,.009],[.23,.011],[.23,.217],[.214,.242],[0,.242]])
    for(let j=0;j<3;j++)oval(k,0xc26b1d,x+(j-1)*.116,y+.094+j%2*.059,z+.229-.03*Math.abs(j-1),.032,.032,.018)
  }else if(id==='smoked'){
    produce(k,id,x,y+.151,z,.213)
  }else{
    form(0x3f8893,[[0,0],[.137,.012],[.213,.106],[.257,.226],[.236,.227],[0,.156]])
    form(color??cream,[[.231,.211],[0,.22]])
    for(let i=0;i<6;i++)k.leaf(i%2?0x82ae39:0xffc75a,x+sin(i)*.142,y+.22,z+cos(i)*.142,.047,.033,.054)
  }
}

function wheels(model,part){
  const rotor=part(model,'풍차 날개',1.11,2.729,1.335,k=>{
    for(let j=0;j<4;j++){
      const a=j*PI/2
      k.beam(wood,[0,0,0],[sin(a)*1.015,cos(a)*1.015,0],.085)
      for(let i=0;i<5;i++){
        const len=.309+.157*i
        k.box(i===4?0xd4542a:cream,len*sin(a),len*cos(a),.047,.156+i*.037,.14,.056,roll(-a))
      }
      for(const sign of [-1,1])k.beam(wood,[.227*sin(a)+sign*.076*cos(a),.227*cos(a)-sign*.076*sin(a),.041],
        [1.017*sin(a)+sign*.163*cos(a),1.017*cos(a)-sign*.163*sin(a),.041],.036)
    }
    k.round(brass,0,0,.071,.151,.214,.133,12,forward)
    k.round(iron,0,0,.197,.075,.045,.072,6,forward)
  })
  const wheel=part(model,'분쇄기 벨트 풀리',2.25,1.26,1.401,(k,{turned})=>{
    turned(iron,0,0,-.076,[[.463,0],[.558,0],[.572,.027],[.572,.151],[.532,.183],[.469,.183],[.463,0]],16,7,true)
    for(let i=0;i<6;i++){
      const a=i*PI/3
      k.beam(wood,[0,0,0],[.507*sin(a),.507*cos(a),0],.079)
      k.round(brass,.517*sin(a),.517*cos(a),.108,.031,.041,.032,7,forward)
    }
    k.round(brass,0,0,.02,.139,.31,.14,8,forward)
  })
  return t=>{rotor.rotation.z=.689+t*1.41;wheel.rotation.z=-t*3.17}
}

export function fitStation(model,a,moving,part){
  const id=a.site??({'사료 분쇄기':'mill','유제품 가공기':'dairy','오븐':'oven','훈제기':'smoker','조리대':'stove'})[a.name]
  const jobs=a.jobs??[],done=jobs.filter(j=>j.state==='done')
  const current=jobs.find(j=>j.state==='working')
  const active=!!current||(!jobs.length&&a.state==='busy')
  const tick=[]
  if(a.state){
    const complete=a.state==='done'
    const rack=part(model,complete?'가공 완료':'가공 중',1.5,0,1.943,(k,{eased,turned})=>{
      if(complete){
        for(const [index,job] of done.entries()){
          const x=done.length===1&&active?(id==='stove'?-.609:.793):(index-(done.length-1)*.5)*.695
          turned(0x894326,x,.773,0,[[0,0],[.283,.025],[.309,.089],[.307,.104],[0,.105]],14,3)
          k.round(cream,x,.881,0,.289,.022,.287,14)
          serving(k,job.recipe,x,.895,0)
        }
      }
      eased(iron,0,.453,0,.694,.27,.097,.043,7)
      for(const s of [-1,1])k.round(brass,s*.276,.453,.051,.026,.023,.029,6,forward)
      if(active)for(let j=0;j<3;j++)k.leaf(0xffdc70,(j-1)*.134,.453,.062,.048,.049,.041)
      if(current){
        const items=Object.keys(RECIPES[current.recipe]?.inputs??{})
        const x0=id==='stove'?.676:id==='mill'?-.23:id==='smoker'?-.42:0
        const y=id==='mill'?1.948:id==='oven'?1.174:id==='smoker'?1.085:1.056
        const z=id==='mill'?-.976:id==='stove'?-.438:id==='oven'?-.061:-.141
        if(id==='smoker'||id==='dairy')eased(wood,x0,.872,z,.967,.096,.418,.033,3)
        items.forEach((item,i)=>produce(k,item,x0+(i-(items.length-1)*.5)*.278,y,z,.14))
      }
    })
    rack.userData.jobs=jobs
    if(complete){
      const badge=part(model,'완성 표시',1.5,0,1.91,k=>{
        oval(k,0xffcb47,0,0,0,.253,.251,.109)
        k.round(0xffcb47,0,-.212,0,.021,.214,.126,6)
        for(const s of [-1,1]){
          k.beam(0x275749,[-.132*s,0,s*.101],[-.036*s,-.076,s*.113],.058)
          k.beam(0x275749,[-.036*s,-.076,s*.113],[.128*s,.103,s*.089],.058)
        }
      })
      tick.push(t=>badge.position.y=(id==='mill'?3.989:3.043)+.073*sin(t*2.35))
    }
  }
  if(id==='mill'){
    const rotate=wheels(model,part)
    rotate(0)
    if(active)tick.push(rotate)
  }
  if(active){
    if(id==='stove'){
      const stir=part(model,'국자',.93,1.31,1,k=>{
        k.round(({sauce:0xdb402b,soup:0xffd579,pickle:0x9fb945})[current?.recipe]??0xd47b28,0,-.014,0,.472,.042,.464,16)
        k.beam(wood,[.183,-.033,0],[.345,.473,0],.054)
        oval(k,brass,.345,.465,0,.055,.073,.057)
        for(let j=0;j<7;j++)k.leaf(j%2?0xffd374:0x70a949,.296*sin(j*2.37),.013,.292*cos(j*2.37),.058,.035,.043)
      })
      tick.push(t=>stir.rotation.y=t*2.4)
    }else if(id==='dairy'){
      const churn=part(model,'교반축',1.5,0,1,k=>{
        for(const side of [-1,1]){
          k.round(iron,side*.64,1.886,0,.046,.319,.046,8)
          k.round(brass,side*.64,2.061,0,.134,.063,.129,12)
        }
      })
      tick.push(t=>churn.position.y=.082*sin(t*5))
    }else if(id==='oven'||id==='smoker'){
      const glow=part(model,'불씨',1.5,.996,1.927,k=>{
        for(let j=-3;j<=3;j++)oval(k,j%2?0xff8515:0xffdc70,j*.154,.042,0,.084,.081+.058*cos(j*3),.048)
      })
      tick.push(t=>glow.scale.y=.76+.216*sin(8*t)+.174*sin(15*t))
    }
    const [x,y,z]=({mill:[1.27,1.965,.821],dairy:[1.51,1.21,1.659],stove:[.928,1.46,1],oven:[2.04,2.633,.7],smoker:[2.04,3.17,.7]})[id]
    for(let i=0;i<3;i++){
      const vapor=part(model,id==='mill'?'겨':'김',0,0,0,k=>{
        for(let j=0;j<3;j++)oval(k,id==='mill'?0xffcd63:id==='smoker'?0xaeb4bb:0xfff5df,.094*sin(j*2.3),j*.071,0,.108,.109,.114)
      })
      tick.push(t=>{
        const f=(t*.641+i/3+a.x*.219)%1
        vapor.position.set(x+.132*sin(f*5)+.15*f,y+f*(id==='dairy'?.559:1.092),z+.067*sin(t+i))
        vapor.scale.setScalar((id==='mill'?.287:id==='dairy'?.39:.837)*sin(f*PI))
      })
    }
  }
  for(const f of tick){f(0);moving.push(f)}
}
