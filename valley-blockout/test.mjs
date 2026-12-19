import {build} from 'esbuild'
process.chdir(import.meta.dirname)
const bundle=await build({entryPoints:['check.mjs'],bundle:true,platform:'node',format:'esm',write:false})
await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
