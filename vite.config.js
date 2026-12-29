import vue from '@vitejs/plugin-vue'
import {fileURLToPath} from 'node:url'
export default ({mode})=>{
 const publish=mode==='public'
 return {
  plugins:[vue()],
  base:publish?'./':'/',
  publicDir:false,
  resolve:{alias:{'@entry':fileURLToPath(new URL(publish?'./Public.vue':'./App.vue',import.meta.url))}},
  build:{outDir:publish?'dist-public':'dist',sourcemap:false}
 }
}
