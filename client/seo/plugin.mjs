import { build } from 'esbuild';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

export function publicPages(config, env) {
  let pages;
  return {
    name: 'public-pages',
    async buildStart() {
      const outfile = resolve('node_modules', 'landing-'+randomUUID()+'.cjs');
      await build({
        entryPoints:['seo/render.jsx'], bundle:true, platform:'node', packages:'external',
        jsx:'automatic', outfile, loader:{'.css':'empty'},
        define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}
      });
      const load = createRequire(import.meta.url);
      try {
        const prod = env === 'production';
        pages = load(outfile).generate(!config.missing && (!env || prod),prod,config.missing);
      } finally {
        delete load.cache[outfile];
        unlinkSync(outfile);
      }
    },
    generateBundle(){
      for(const [path,source] of pages.files){
        this.emitFile({type:'asset',fileName:path.slice(1),source});
      }
    },
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        const path = req.url.split('?')[0];
        const key = path.includes('.') ? path : path+'.html';
        if (!pages?.files.has(key)) return next();
        res.setHeader('Content-Type',(key.endsWith('.html')?'text/html':key.endsWith('.xml')?'application/xml':'text/plain')+'; charset=utf-8');
        res.end(pages.files.get(key));
      });
    },
    transformIndexHtml(source){
      return source.replace('<title>Partner-Finder</title>',()=>pages.head)
        .replace('<div id="root"></div>',()=>'<div id="root">'+pages.landing+'</div><noscript>Enable JavaScript to sign in or register.</noscript>');
    }
  };
}
