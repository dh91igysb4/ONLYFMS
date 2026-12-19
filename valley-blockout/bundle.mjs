import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
export const assets={
  loader:{'.png':'dataurl'},
  plugins:[{name:'campus-shell',setup(build){
    build.onLoad({filter:/b-dorm2\.bin\.gz$/},({path})=>({contents:gunzipSync(readFileSync(path)),loader:'binary'}))
  }}]
}
