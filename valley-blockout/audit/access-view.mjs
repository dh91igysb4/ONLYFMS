// This view reads a generated file only. In particular, selecting a route
// or a tide does not move the player, alter a map or change the player's save.
export function accessView({data,place,grid,unit,point,face,refresh}){
  const $=id=>document.getElementById(id)
  const activity=$('activity'),high=$('highTide'),mode=$('filter')
  const active=()=>mode.value==='access'
  const selected=()=>data.access[place.value]
  const current=()=>high.checked&&selected().high?selected().high:selected()
  const entry=()=>current().entries[activity.selectedIndex]
  const sample=()=>entry()?.front
  const {totals,accessLabels}=data
  const colors={ready:'#0e786b',conditional:'#835a18',check:'#ac422b',different:'#ac422b'}
  const dirs={right:0,down:Math.PI/2,left:Math.PI,up:-Math.PI/2}
  $('stats').textContent=totals.areas+'개 지역의 '+totals.layouts+'개 배치에서 경로를 살폈어. 기본 낚시터 '+totals.access.spots+'종 중 '+totals.access.reached+'종에 접근할 자리가 있어.'
  $('fishStats').textContent='원래 좌표와 비교하면 통행이 다른 칸은 '+(totals.blocked+totals.opened).toLocaleString('ko-KR')+'개야. 위치가 달라져도 같은 기능에 접근할 수 있으면 지형을 고칠 필요가 없어.'
  let last='',key=''
  function options(){
    const id=place.value+'-'+high.checked
    if(last!==id){
      const prev=key||activity.value
      activity.replaceChildren()
      const entries=current().entries
      for(const r of entries){
        const suffix=r.state==='ready'?'':' · '+accessLabels[r.state]
        activity.append(new Option(r.name+suffix,r.key))
      }
      if(entries.some(e=>e.key===prev))activity.value=prev
      last=id;key=''
    }
  }
  function jump(id,item){
    place.value=id;mode.value='access';high.checked=false;key=item;last=''
    refresh()
    $('maps').scrollIntoView({block:'start'})
  }
  for(const [name,id,item] of [
    ['마을 부두','village','fish/pier'],['회관 옷 가게','hall','fixture/hall/wardrobe'],
    ['산정 호수 온천','summit','fish/hotspring'],['갯벌 물때','tideflat','fish/estuary'],
    ['폐광 사다리','mine2','travel/up'],['39층 돌','mine39','fixture/mine39/node/rock']
  ]){
    const b=document.createElement('button')
    b.textContent=name;b.onclick=()=>jump(id,item);$('quick').append(b)
  }
  function circle(ctx,x,y,r,fill,stroke){
    ctx.beginPath();ctx.arc(x+.5,y+.5,r,0,Math.PI*2)
    ctx.fillStyle=fill;ctx.fill()
    if(stroke){ctx.lineWidth=.15;ctx.strokeStyle=stroke;ctx.stroke()}
  }
  function draw(ctx){
    const on=active()
    $('legacyLegend').hidden=$('castBox').hidden=on
    $('pathLegend').hidden=$('useControls').hidden=!on
    $('tideBox').hidden=!selected().high
    if(!on)return false
    options()
    const {start,terrain}=current(),item=entry()
    const palette={'.':'#d2e1c7','#':'#416762','~':'#91a797'}
    ctx.fillStyle='#365c54';ctx.fillRect(0,0,grid.width/unit,grid.height/unit)
    terrain.forEach((row,z)=>[...row].forEach((t,x)=>{
      ctx.fillStyle=palette[t]
      ctx.fillRect(x+.011,z+.011,.978,.978)
    }))
    if(item){
      for(const [x,z] of item.points)circle(ctx,x,z,.28,'#0e786b')
      ctx.lineCap='round';ctx.lineJoin='round'
      for(const [color,width] of [['#17443b',.65],['#ffcf56',.38]]){
        ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width
        item.route.forEach(([x,z],i)=>i?ctx.lineTo(x+.5,z+.5):ctx.moveTo(x+.5,z+.5))
        ctx.stroke()
      }
    }
    circle(ctx,...start,.56,'#fffdf5','#154743')
    if(sample()){
      const [x,z,f]=sample()
      circle(ctx,x,z,.52,'#e86243','#fffdf5')
      if(f){
        ctx.save();ctx.translate(x+.5,z+.5);ctx.rotate(dirs[f])
        ctx.beginPath();ctx.moveTo(1.43,0);ctx.lineTo(.65,.48);ctx.lineTo(.65,-.48);ctx.closePath()
        ctx.lineWidth=.11;ctx.strokeStyle='#fffdf5';ctx.stroke();ctx.fillStyle='#b53f28';ctx.fill()
        ctx.restore()
      }
    }
    const stat=$('tiles'),info=$('tileInfo')
    stat.replaceChildren();info.replaceChildren()
    if(!item){stat.textContent='검사 대상 없음';return true}
    const status=document.createElement('span')
    status.className='pill';status.style.background=colors[item.state];status.style.color='white';status.textContent=accessLabels[item.state]
    stat.append(status,item.kind+' · '+item.name)
    info.textContent=item.note
    point.textContent=item.front?'출발점에서 '+(item.route.length-1)+'칸  ·  '+item.points.length.toLocaleString('ko-KR')+'개 위치·방향 조합'+(item.front[2]?'  ·  '+face[item.front[2]]+' 방향':''):'이 예시에서는 경로를 확인하지 못했어.'
    return true
  }
  mode.onchange=refresh;activity.onchange=refresh;high.onchange=refresh
  return {draw,hit(x,z){
    if(!active())return false
    const flags=entry()?.points.filter(([a,b])=>a===x&&b===z).map(([, ,f])=>face[f]||'접근 지점')||[]
    const tile={'.':'접근 가능','#':'지형·물체','~':'출발점과 분리된 칸'}[current().terrain[z]?.[x]]
    if(tile)point.textContent='('+x+', '+z+')  ·  '+(flags.length?entry().name+'  ·  '+flags.join(' / '):tile)
    return true
  }}
}
