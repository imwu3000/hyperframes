'use strict';
// Reproducible localization layer for the 0.10.46 npm Studio distribution.
// Only the Studio entry document and its private set of chunks are changed.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const {parse}=require(path.join(root,'app/node_modules/acorn'));
const studio=path.join(root,'app/node_modules/hyperframes/dist/studio');
const assets=path.join(studio,'assets'), entry='index-BHsxQUtc.js';
const read=file=>fs.readFileSync(file,'utf8');
const code=read(path.join(assets,entry));
if(crypto.createHash('sha256').update(code).digest('hex')!=='080f60857a9d14fa3fb2a437fc30ab391fb4852a8756cfe3693a453bfe05d2ec')throw Error('Review Studio version before rebuilding.');
const dict=JSON.parse(read(path.join(__dirname,'translations.json')));
for(const [key,v] of Object.entries(dict)){
  if(!Array.isArray(v)||v.length!==3||v.some(s=>typeof s!=='string'||!s.trim()))throw Error('Invalid translations: '+key);
}
const tree=parse(code,{ecmaVersion:'latest',sourceType:'module'});
const pieces=[];
const src=n=>code.slice(n.start,n.end);
const attr=new Set(['label','title','tooltip','aria-label','aria-description','placeholder','description','hint','sentence','heading','emptyText','helperText','subtitle','actionLabel','desc','message','detail','summary']);
function display(n){
  if(!n)return false;
  if(n.type==='Literal')return typeof n.value==='string' && Object.hasOwn(dict,n.value.trim());
  if(n.type==='TemplateLiteral')return /[a-zA-Z]{2}/.test(n.quasis.map(q=>q.value.raw).join(''));
  if(n.type==='ConditionalExpression')return display(n.consequent)||display(n.alternate);
  if(n.type==='LogicalExpression')return display(n.left)||display(n.right);
  if(n.type==='MemberExpression')return ['label','title','desc','description','hint','tooltip','summary'].includes(n.property.name);
  return false;
}
// Clip menus render option names as the second child next to a checkmark.
// Scope this to ChoiceSubmenu so that authored text and shortcut keys stay intact.
const choiceStart=code.indexOf('function cve({label:e,sections:t,activeId:n,onPick:r,preview:i})');
const choiceEnd=code.indexOf('const gen=[{choices:Kie}',choiceStart);
const splitLabel=code.indexOf('p.jsx("span",{children:S}),p.jsx("span",{className:"text-neutral-500 text-[10px] ml-3",children:h??Cr("split"');
if(choiceStart<0||choiceEnd<0||splitLabel<0)throw Error('Review Studio clip menu anchors');
function visit(n) {
  if(!n||!n.type)return;
  if(n.type==='CallExpression'&&/^p\.jsxs?$/.test(src(n.callee))&&n.arguments[1]?.type==='ObjectExpression'){
    const [type,attrs]=n.arguments;
    const props=attrs.properties, raw=src(attrs);
    const bare=type.type==='Literal'?type.value:'';
    const choice=n.start>choiceStart&&n.start<choiceEnd;
    const fields=[],items=[];
    const hidden=/^(?:input|textarea|pre|code|script|style|iframe|svg|path|video|audio|canvas)$/.test(bare);
    // These views also use dynamic panel captions or a destructured label.
    const labelHost=/hf-dock-tab-label|hf-trim-shine|shine:t,children:t|w-\[46px\] shrink-0 truncate text-text-0|role:"radio"|role:"menuitemcheckbox"/.test(raw.slice(0,320));
    for(const prop of props){
      if(prop.type!=='Property')continue;
      const k=prop.key.name||prop.key.value, value=prop.value;
      // In this pinned bundle these fields are project names, authored layer labels,
      // variable names/options, gallery titles and media labels. Never localize them.
      if([781174,2055514,2093481,2762577,3225652,3225986,3306218,3306401,3336784,4299310,4430482,
          4561813,4562413,4684055,4693076,4708595,4721069,4722823,4746388,4750083,
          4765864,4768523].includes(prop.start))continue;
      if(k==='options' && type.name==='u3' && /label:"(Quality|Resolution)"/.test(raw))fields.push(k);
      if(k==='children'&&!hidden){
        if(value.type==='ArrayExpression'){
          value.elements.forEach((item,index)=>{
            if(display(item)||(choice&&bare==='span'&&index===1&&item?.type==='Identifier'))items.push(index);
          });
        }else if(display(value)||labelHost||n.start===splitLabel||(choice&&src(value)==='x.heading')||
          (bare==='span'&&(/^\{className:"hf-fx-(preset|add)-group-label/.test(raw)||/^Z\.(inLabel|outLabel)$/.test(src(value))))||
          /^(lrt\[|jzn\(|o\.node$)/.test(src(value)) ||
          (value.type==='Identifier'&&['legend','label'].includes(bare))) fields.push(k);
      }else if(attr.has(k)&&(!hidden||['placeholder','title','aria-label','aria-description'].includes(k)) &&
         (display(value)||value.type==='Identifier'||value.type==='TemplateLiteral'||['l.disabledReason','A.does'].includes(src(value)))) fields.push(k);
    }
    if(fields.length||items.length){
      pieces.push([n.start,'__hfLocale.ui('+JSON.stringify(fields)+','+JSON.stringify(items)+',']);
      pieces.push([n.end,')']);
    }
  }
  for(const x of Object.values(n)) if(Array.isArray(x))x.forEach(visit);else if(x&&x.type)visit(x);
}
visit(tree);
const header='u&&p.jsx(aSn,{}),p.jsx(ol.WindowMenu,{})';
if(code.split(header).length!==2)throw Error('Unrecognized toolbar');
pieces.push([code.indexOf(header),'p.jsx(__hfLocale.LanguageMenu,{}),']);
pieces.sort((a,b)=>a[0]-b[0]);
let body='',pos=0;
for(const [at,fragment] of pieces){body+=code.slice(pos,at)+fragment;pos=at}
body+=code.slice(pos);
// With a sandboxed preview the clip tool cannot patch the live DOM. Its next
// discovery pass would undo the saved checkmark (and a second pick could use
// a stale FX chain). Refresh the preview only after a successful preset save.
function patchMenu(anchor,replacement){
  if(body.split(anchor).length!==2)throw Error('Review Studio preset commit: '+anchor);
  body=body.replace(anchor,()=>replacement);
}
patchMenu('F=kan({projectIdRef:S,','F=kan({refreshPresets:a,projectIdRef:S,');
patchMenu('function kan({projectIdRef:e,','function kan({refreshPresets,projectIdRef:e,');
patchMenu('?(k.settle(v),{status:"saved"}):C(UO("This clip has no id',
  '?(k.settle(v),(y===ni||y===jm)&&A===e.current&&s.current&&Ue(s.current)&&refreshPresets(),{status:"saved"}):C(UO("This clip has no id');
patchMenu('[d,t,r,i,o,a,n,e]);return{setLive:c,setQuiet:m','[d,t,r,i,o,a,n,e,s,refreshPresets]);return{setLive:c,setQuiet:m');
const injected=read(path.join(__dirname,'runtime.js')).replace('/*DICTIONARY*/{}',()=>JSON.stringify(dict));
const bundle=injected+'\n'+require('../tts/integrate.cjs')(require('../subtitles/integrate.cjs')(body));
parse(bundle,{ecmaVersion:'latest',sourceType:'module'});
require('../speech/install.cjs')();
const files=fs.readdirSync(assets).filter(f=>f.endsWith('.js')&&!f.startsWith('hf4-'));
const stamp='hf4-'+crypto.createHash('sha256').update(bundle).digest('hex').slice(0,10)+'-';
function replaceNames(s){return s.replace(/[\w-]+\.js\b/g,name=>files.includes(name)?stamp+name:name)}
for(const name of files)fs.writeFileSync(path.join(assets,stamp+name),replaceNames(name===entry?bundle:read(path.join(assets,name))));
const html=path.join(studio,'index.html');
const page=read(html).replace(/(?:hf4-[a-f0-9]+-)?index-BHsxQUtc\.js/,stamp+entry);
if(!page.includes('/assets/'+stamp+entry))throw Error('No Studio entry');
fs.writeFileSync(html+'.localized',page);
fs.renameSync(html+'.localized',html);
console.log({localeEntries:Object.keys(dict).length,reactSites:(pieces.length-1)/2,entry:stamp+entry});
