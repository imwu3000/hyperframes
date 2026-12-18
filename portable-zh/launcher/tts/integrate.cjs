'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
module.exports=function(body){
  const patch=(before,after)=>{
    if(body.split(before).length!==2)throw Error('Review Studio voice panel anchor: '+before);
    body=body.replace(before,()=>after);
  };
  patch('"catalog","subtitles","design"','"catalog","subtitles","voiceover","design"');
  patch('"catalog","subtitles"],own=','"catalog","subtitles","voiceover"],own=');
  patch('subtitles:__hfSubs.Icon,design:', 'subtitles:__hfSubs.Icon,voiceover:__hfVoice.Icon,design:');
  patch('subtitles:{keepMounted:true,title:', 'voiceover:{keepMounted:true,title:"Voiceover",zone:"left",reopen:{near:"subtitles",direction:"within"}},subtitles:{keepMounted:true,title:');
  patch('if(!i.hfSubPanel)__hfSubs.restore(e,n);return','if(!i.hfSubPanel)__hfSubs.restore(e,n);if(!i.hfVoicePanel)__hfVoice.restore(e,n);return');
  patch('...u.toJSON(),hfSubPanel:1','...u.toJSON(),hfSubPanel:1,hfVoicePanel:1');
  const end='p.jsx(__hfSubs.Bridge,{},d+"-subs")';
  patch(end,end+',p.jsx(ol.Panel,{id:"voiceover",children:p.jsx(__hfVoice.Panel,{recordEdit:subEdit,reload:subReload},d)}),p.jsx(__hfVoice.Bridge,{},d+"-voice")');
  patch('const hfSubRow=__hfSubs.isTrack(a);if(hfSubRow)n=hfSubTitle;', 'const hfSubRow=__hfSubs.isTrack(a),hfVoiceRow=__hfVoice.isTrack(a);if(hfSubRow)n=hfSubTitle;if(hfVoiceRow)n=hfVoiceTitle;');
  patch('hfSubTitle=__hfSubs.useTitle(a),j=__hfSubs.isTrack(a)?hfSubTitle:', 'hfSubTitle=__hfSubs.useTitle(a),hfVoiceTitle=__hfVoice.useTitle(a),j=__hfVoice.isTrack(a)?hfVoiceTitle:__hfSubs.isTrack(a)?hfSubTitle:');
  patch('showTrackLabel:R||hfSubRow','showTrackLabel:R||hfSubRow||hfVoiceRow');
  patch('"data-hf-sub-row":hfSubRow?', '"data-hf-voice-row":hfVoiceRow?__hfVoice.clipId(a[0]):void 0,"data-hf-sub-row":hfSubRow?');
  patch('"data-hf-sub-clip":__hfSubs.clipId(t),','"data-hf-voice-clip":__hfVoice.clipId(t),"data-hf-sub-clip":__hfSubs.clipId(t),');
  patch('children:[qn.map(va),jn&&p.jsx(bp,','children:[p.jsx(__hfVoice.Design,{selection:e,project:h},e.element?.id),qn.map(va),jn&&p.jsx(bp,');
  const code=require('../../app/node_modules/esbuild').transformSync(read('panel.jsx'),{loader:'jsx',jsxFactory:'f.createElement',jsxFragment:'f.Fragment',charset:'utf8',target:'es2022'}).code;
  const first=body.search(/const __hfSubs\s*=/);
  if(first<0)throw Error('Subtitle module unavailable');
  return [body.slice(0,first),read('core.js'),code.replace('"__VOICE_LANG__"',()=>read('lang.json')).replace('"__VOICE_CSS__"',()=>JSON.stringify(read('panel.css'))),body.slice(first)].join('\n');
};
