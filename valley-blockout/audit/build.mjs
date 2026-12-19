import {execFileSync} from 'node:child_process'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {report} from './report.mjs'
process.chdir(resolve(import.meta.dirname,'..'))
const dir='proof/remaster/'
mkdirSync(dir,{recursive:true})
const save=(file,s)=>writeFileSync(dir+file,s)
const data=report(),rev=execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim()
data.rev=rev
console.log(data.counts,data.totals)
const {rows,labels,maps}=data
const csv=(header,records)=>'\ufeff'+[header,...records].map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
save('inventory.json',JSON.stringify(data,null,2))
save('inventory.csv',csv(['분류','원작 ID','이름','판정','원작 근거','3D 대응','비교 결과'],
  rows.map(r=>[r.group,r.id,r.name,labels[r.status],r.source,r.target,r.note])))
const uses=[]
for(const m of maps){
  const layout=data.access[m.id]
  for(const [tide,part] of [[layout.high?'썰물':'기본',layout],['밀물 가정',layout.high]]){
    if(!part)continue
    for(const r of part.entries)uses.push([m.id,m.name,tide,r.kind,r.key,r.name,data.accessLabels[r.state],
      r.points.length,...(r.front??['','','']),r.source,r.note])
  }
}
save('access.csv',csv(['배치 ID','지역','조건','분류','기능 ID','기능','3D 동선','후보 수','예시 X','예시 Z','방향','근거','범위와 한계'],uses))
const cells=[]
for(const m of maps){
  const append=(...fields)=>cells.push([m.id,m.name,...fields])
  m.tiles.forEach((row,y)=>[...row].forEach((c,x)=>{
    if(c==='+'||c==='-')append('칸',x,y,'','',c==='-'?'통행':'차단',c==='+'?'통행':'차단','','')
  }))
  for(const [x,y,u,v,allowed] of m.edges)append('경계',x,y,u,v,allowed?'통행':'차단',allowed?'차단':'통행','','')
  for(const c of m.casts)if(c.blocked)append(c.kind==='drill'?'얼음 뚫기':'낚시',c.x,c.y,'','','통행','차단',c.spot,c.facing)
}
save('locations.csv',csv(['배치 ID','이름','유형','X','Y','도착 X','도착 Y','원작','3D 산책','낚시터','방향'],cells))
const bundle=await build({entryPoints:['audit/review.mjs'],bundle:true,minify:true,write:false,legalComments:'none'})
const inline=value=>value.replaceAll('</script','<\\/script')
save('index.html',readFileSync('audit/page.html','utf8').replace('/* report */',()=>inline(JSON.stringify(data))).replace('/* script */',()=>inline(bundle.outputFiles[0].text)))
