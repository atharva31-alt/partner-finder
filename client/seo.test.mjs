import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const site = 'https://partner-finder-chi.vercel.app';
const paths = ['/','/sports','/about','/how-it-works',...['cricket','football','tennis','basketball','badminton','running'].map(s=>'/sports/'+s)];
const read = file => readFileSync('dist/'+file,'utf8');
const xml = read('sitemap.xml');
assert.match(xml,/<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
assert.deepEqual([...xml.matchAll(/<url><loc>([^<]+)<\/loc><\/url>/g)].map(m=>m[1]).sort(), paths.map(p=>site+p).sort());
assert.equal(read('robots.txt'),'User-agent: *\nAllow: /\nSitemap: '+site+'/sitemap.xml\n');
const titles = new Set(), descriptions = new Set();
for (const path of paths) {
  const source = read(path==='/'?'index.html':path.slice(1)+'.html');
  assert.equal(source.match(/<h1\b/g)?.length,1,path);
  assert.ok(source.includes('name="robots" content="index,follow"'));
  assert.ok(source.includes('rel="canonical" href="'+site+path+'"'));
  assert.ok(source.includes('property="og:url" content="'+site+path+'"'));
  assert.ok(source.includes('name="twitter:card"'));
  titles.add(source.match(/<title>([^<]+)<\/title>/)[1]);
  descriptions.add(source.match(/name="description" content="([^"]+)"/)[1]);
  const schema = JSON.parse(source.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.equal(schema['@context'],'https://schema.org');
  const graph = schema['@graph'];
  if(path==='/'){
    assert.deepEqual(graph.map(x=>x['@type']),['WebSite','Organization','SoftwareApplication']);
    for(const url of paths.slice(1)) assert.ok(source.includes('href="'+url+'"'),url);
    assert.ok(source.includes('Content-Security-Policy'));
  } else {
    assert.ok(source.includes('href="/#register"'));
    assert.doesNotMatch(source,/<script type="module"|\/api\//);
    assert.equal(graph[0]['@type'],'BreadcrumbList');
    const items = graph[0].itemListElement;
    assert.equal(items.at(-1).item,site+path);
    items.forEach((x,i)=>{
      assert.equal(x.position,i+1);
      assert.equal(x['@type'],'ListItem');
      assert.ok(x.name && paths.some(p=>site+p===x.item));
    });
  }
  for(const [,href] of source.matchAll(/(?:href|src)="([^"]+)"/g)){
    const url = new URL(href,site+path);
    assert.equal(url.origin,site);
    assert.ok(paths.includes(url.pathname) || existsSync('dist'+url.pathname),href);
  }
}
assert.equal(titles.size,paths.length);
assert.equal(descriptions.size,paths.length);
assert.match(read('404.html'),/content="noindex"/);
console.log('Checked all ten public documents, structured data, internal links and discovery files');
