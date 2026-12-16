import {create,copy,idle,random,saves,score,tick,type Range} from './match.ts'
export const REF={latency:.275,error:.40}
export function botGame(name:string,skill=REF,range:Range='mix'){
  let seed=0
  for(const c of name)seed=Math.imul(seed,31)+c.charCodeAt(0)
  const s=create(seed,range), r=random(seed)
  let delay=0
  while(!s.done){
    if(s.time===0)delay=Math.round(60*(skill.latency+.14*(r()-.5)))
    if(s.time!==delay||s.finish>=0){tick(s);continue}
    const estimate=copy(s)
    estimate.keeper.x=7
    while(estimate.ball.p.z>1.2 && estimate.time<145 && estimate.finish<0)tick(estimate)
    const x=estimate.ball.p.x+skill.error*(r()*2-1), y=estimate.ball.p.y+skill.error*(r()*2-1)
    if(Math.abs(x)<.365 && y>.51 && y<1.76){
      const end=estimate.time+5
      while(s.time<end && s.finish<0 && s.time>=0)tick(s,{...idle,brace:true})
      continue
    }
    const side=Math.abs(x)<.58?0:Math.sign(x)
    const move=y<.45?1:y>1.42?3:Math.abs(x)>1.72&&y>.68?4:2
    const window=estimate.time-s.time
    const travel=Math.min(1,Math.abs(x)/[1,2.33,1.54,2.5,2.9][move])
    const lead=side ? Math.round([0,18,12,21,21][move]*(.29+.71*travel)):15
    const wait=Math.max(0,window-lead)
    for(let j=0;j<wait && s.finish<0;j++)tick(s,{...idle,x:Math.abs(x-s.keeper.x)>[0,2.36,1.59,2.55,3.05][move]?side:0})
    // Use the same unified dive as the default controls. The height estimate only sets timing.
    tick(s,{...idle,move:saves.dive,side})
  }
  return s
}
export function botAverage(n:number,skill=REF,range:Range='mix'){
  let sum=0
  for(let i=0;i<n;i++)sum+=score(botGame('session'+i,skill,range))
  return sum/n
}
