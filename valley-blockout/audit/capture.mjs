// Local only. The ordinary review page has no write end point.
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {build} from 'esbuild'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
process.chdir(resolve(import.meta.dirname,'..'))
const host='127.0.0.1',port=8391,origin='http://'+host+':'+port,dir='proof/remaster/'
const key=randomBytes(18).toString('hex')
mkdirSync(dir,{recursive:true})
createServer(async(req,res)=>{
  function send(code,text){
    res.writeHead(code,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
    res.end(text)
  }
  if(req.headers.host!==host+':'+port)return send(400,'Invalid host')
  if(req.method==='GET'&&req.url==='/'){
    try{
      const js=(await build({entryPoints:['audit/capture-view.mjs'],write:false,bundle:true,minify:true,define:{CAPTURE_KEY:JSON.stringify(key)}})).outputFiles[0].text
      return send(200,'<!doctype html><html lang="ko"><meta charset="utf-8"><title>장비 검증</title><body><h1>원작 장비를 불러오는 중</h1><script>'+js.replaceAll('</script','<\\/script')+'</script>')
    }catch(e){return send(500,e.message)}
  }
  const file=req.url.match(/^\/(tools|hats|rods|poses|angles)\.jpg$/)?.[0]
  if(!file||req.method!=='POST')return send(404,'Unknown file')
  if(req.headers.origin!==origin||req.headers['x-frame']!==key||req.headers['content-type']!=='image/jpeg')return send(403,'Invalid capture')
  const parts=[]
  let size=0
  for await(const chunk of req){
    if((size+=chunk.length)>4500000)return send(413,'Too large')
    parts.push(chunk)
  }
  const buf=Buffer.concat(parts)
  if(buf[0]!==255||buf[1]!==216||buf.at(-2)!==255||buf.at(-1)!==217)return send(415,'Invalid image')
  writeFileSync(dir+file,buf)
  console.log(file,size)
  send(201,'ok')
}).listen(port,host,()=>console.log(origin))
