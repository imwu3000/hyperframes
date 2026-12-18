'use strict';
// These anchors are scoped to the signed-off Studio entry hash in i18n/build.cjs.
const path=require('node:path'),fs=require('node:fs');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
module.exports=function(body){
  function patch(old,next){
    if(body.split(old).length!==2)throw Error('Studio subtitle anchor changed: '+old);
    body=body.replace(old,()=>next);
  }
  patch('"code","catalog","design"','"code","catalog","subtitles","design"');
  patch('"code","catalog"],own=','"code","catalog","subtitles"],own=');
  patch('catalog:Blt,design:', 'catalog:Blt,subtitles:__hfSubs.Icon,design:');
  patch('catalog:{title:"Catalog"', 'subtitles:{keepMounted:true,title:"Subtitles",zone:"left",reopen:{near:"catalog",direction:"within"}},catalog:{title:"Catalog"');
  patch('e.fromJSON(i);return','e.fromJSON(i);if(!i.hfSubPanel)__hfSubs.restore(e,n);return');
  patch('Jo({dockLayout:u.toJSON()},void 0,e,n)','Jo({dockLayout:{...u.toJSON(),hfSubPanel:1}},void 0,e,n)');
  patch('n.set(a,g)})},[n,e]', 'n.set(a,g);if(a==="index.html")window.dispatchEvent(new Event("hf-main-saved"))})},[n,e]');
  patch('p.jsx(Ojn,{...r})','p.jsx(Ojn,{...r,subEdit:i.recordEdit,subReload:i.reloadPreview})');
  patch('Ojn=f.memo(function({onSelectComposition:t','Ojn=f.memo(function({subEdit:subEdit,subReload:subReload,onSelectComposition:t');
  const end='p.jsx(njn,{onAddBlock:n,onPreviewBlock:r})})})';
  patch(end,end+',p.jsx(ol.Panel,{id:"subtitles",children:p.jsx(__hfSubs.Panel,{recordEdit:subEdit,reload:subReload},d)}),p.jsx(__hfSubs.Bridge,{},d+"-subs")');
  patch('return p.jsxs("div",{role:"rowheader","aria-colindex":1,className:"sticky left-0 z-12 shrink-0"',
    'const hfSubRow=__hfSubs.isTrack(a);if(hfSubRow)n=hfSubTitle;return p.jsxs("div",{"data-hf-sub-row":hfSubRow?__hfSubs.clipId(a[0]):void 0,role:"rowheader","aria-colindex":1,className:"sticky left-0 z-12 shrink-0"');
  patch('Z=Pte(a),j=l>1?', 'Z=Pte(a),hfSubTitle=__hfSubs.useTitle(a),j=__hfSubs.isTrack(a)?hfSubTitle:l>1?');
  patch('trackLabel:n,clipCount:l,showTrackLabel:R','trackLabel:n,clipCount:l,showTrackLabel:R||hfSubRow');
  patch('R=`${t.label||t.id||t.tag}${OXt(t.playbackRate,t.automation)}`',
    'R=__hfSubs.clipId(t)?__hfSubCore.stamp(Math.round(1e3*t.start))+" → "+__hfSubCore.stamp(Math.round(1e3*(t.start+t.duration))):`${t.label||t.id||t.tag}${OXt(t.playbackRate,t.automation)}`');
  patch('"data-el-id":c?void 0:t.key??t.id','"data-hf-sub-clip":__hfSubs.clipId(t),"data-el-id":c?void 0:t.key??t.id');
  const js=require('../../app/node_modules/esbuild').transformSync(read('panel.jsx'),{
    loader:'jsx',jsxFactory:'f.createElement',jsxFragment:'f.Fragment',charset:'utf8',target:'es2022'
  }).code;
  return [read('parse5.js'),read('core.js'),js.replace('"__HF_LANG__"',()=>read('lang.json')).replace('"__HF_CSS__"',()=>JSON.stringify(read('editor.css'))),body].join('\n');
};
