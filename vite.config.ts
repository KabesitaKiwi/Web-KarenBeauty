import {defineConfig,loadEnv} from 'vite';
export default defineConfig(({mode})=>{const env=loadEnv(mode,process.cwd(),'');const proxy:Record<string,{target:string}>={'/api':{target:'http://127.0.0.1:3000'},'/area-personal':{target:'http://127.0.0.1:3000'}};if(env.ADMIN_SLUG)proxy['/'+env.ADMIN_SLUG]={target:'http://127.0.0.1:3000'};return {server:{host:'0.0.0.0',proxy}};});
