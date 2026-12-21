import { renderToString, renderToStaticMarkup as html } from 'react-dom/server';
import Auth from '../src/Auth';
import Brand from '../src/Brand';
import { Ic, SP } from '../src/icons';
import { sports, info } from './guides.mjs';

const site = 'https://partner-finder-chi.vercel.app';
const home = { path:'/', label:'Home', title:'Sports Partner Finder India | Partner-Finder',
  intro:'Find sports partners near you in India. Match by sport, skill and availability, join local games and plan your next session in team chat.' };
const hub = { path:'/sports', label:'Sports', title:'Find local players by sport | Partner-Finder',
  intro:'Choose a sport to plan your next game. Each guide includes a sample invitation and the details to agree on before you meet.' };
const guides = sports.map(s => ({ ...s, path:'/sports/'+s.name.toLowerCase(), label:s.name,
  title:s.name+' partner finder | Partner-Finder India' }));
const error = {path:'/404',label:'Page not found',title:'Page not found | Partner-Finder',intro:'This page is out of play. Choose a sport below or return home.'};
const pages = [home,hub,...guides,...info];
const trail = p => [home,...(p.name ? [hub] : []),p];

function Head({p, index, production}) {
  const url = site+p.path;
  const graph = p === home ? [
    {'@type':'WebSite', name:'Partner-Finder', url, publisher:{'@id':url+'#publisher'}},
    {'@type':'Organization','@id':url+'#publisher',name:'Partner-Finder',url,logo:site+'/partner-finder-favicon.png'},
    {'@type':'SoftwareApplication',name:'Partner-Finder',url,applicationCategory:'SportsApplication',operatingSystem:'Web browser',description:p.intro}
  ] : [{'@type':'BreadcrumbList',itemListElement:trail(p).map((item,i)=>({
    '@type':'ListItem',position:i+1,name:item.label,item:site+item.path
  }))}];
  return <>
    <title>{p.title}</title>
    <meta name="description" content={p.intro}/>
    <meta name="robots" content={index && p !== error ? 'index,follow' : 'noindex'}/>
    {production && p===home && <meta name="google-site-verification" content="WSdD0tsQbGqxpC9SUJKPC5IfenFPy2WlAH6pLJ7E4IQ"/>}
    <link rel="icon" type="image/png" href="/partner-finder-favicon.png"/>
    <link rel="preload" as="font" type="font/woff2" href="/barlow.woff2" crossOrigin="anonymous"/>
    <link rel="preload" as="font" type="font/woff2" href="/inter.woff2" crossOrigin="anonymous"/>
    <link rel="stylesheet" href="/field.css"/>
    {p!==error && <>
      <link rel="canonical" href={url}/>
      <meta property="og:url" content={url}/>
      <meta property="og:type" content="website"/>
      <meta property="og:site_name" content="Partner-Finder"/>
      <meta name="twitter:card" content="summary_large_image"/>
      {Object.entries({title:p.title,description:p.intro,image:site+'/share.jpg','image:alt':'Partner-Finder sports matchmaking'}).map(([k,v])=>
        <meta key={k} property={'og:'+k} content={v}/>)}
      <meta name="twitter:title" content={p.title}/>
      <meta name="twitter:description" content={p.intro}/>
      <meta name="twitter:image" content={site+'/share.jpg'}/>
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')}}/>
    </>}
  </>;
}

function Page({p}) {
  return <body className="field">
    <header><Brand href="/"/><a href="/#login">Log in ↗</a></header>
    <main>
      {p!==error && <nav aria-label="Breadcrumb">{trail(p).map(x=>x===p ?
        <span key={x.path}>{x.label}</span> : <a key={x.path} href={x.path}>{x.label}</a>)}</nav>}
      <section className="lead">
        <div>
          <h1>{p.name ? <>{p.name} <em>partner finder</em></> : p===hub ? <>Find players <em>by sport</em></> : p===info[1] ? 'About Partner-Finder' : p.label}</h1>
          <p>{p.intro}</p>
          <a className="join" href="/#register">Create your account ↗</a>
        </div>
        {p.name && <aside><Ic n={SP[p.name]} s={52}/><h2>Sample invitation</h2><blockquote>{p.example}</blockquote></aside>}
      </section>
      {p.tips && <section className="tips">{p.tips.map(([h,t],i)=>
        <article key={h}><b aria-hidden="true">0{i+1}</b><h2>{h}</h2><p>{t}</p></article>)}</section>}
      <h2>{p===hub?'Pick your game':'Explore sports guides'}</h2>
      <div className="choices">{guides.filter(x=>x!==p).map(x=>
        <a key={x.path} href={x.path}><Ic n={SP[x.name]} s={32}/><span><strong>{x.name}</strong>{x.focus}</span>↗</a>)}</div>
    </main>
    <footer>{[home,hub,...info].filter(x=>x!==p).map(x=><a key={x.path} href={x.path}>{x.label}</a>)}</footer>
  </body>;
}

export function generate(index,production,missing){
  const head = p=>html(<Head p={p} index={index} production={production}/>);
  const files = new Map();
  for(const p of [...pages.slice(1),error]){
    files.set(p.path+'.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"/>'+head(p)+'</head>'+html(<Page p={p}/>)+'</html>');
  }
  files.set('/robots.txt','User-agent: *\nAllow: /\n'+(index?'Sitemap: '+site+'/sitemap.xml\n':''));
  if(index) files.set('/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+pages.map(p=>'<url><loc>'+site+p.path+'</loc></url>').join('\n')+'\n</urlset>');
  const landing = missing ? '' : renderToString(<><canvas id="wall"/><Auth/><div id="toasts" role="status"/></>).replace(/<(input|button)\b/g,'<$1 disabled');
  return {files, head:head(home), landing};
}
