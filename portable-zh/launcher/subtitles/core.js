/* Times in integer milliseconds. parse5 supplies byte-preserving HTML edit ranges. */
const __hfSubCore = (() => {
  const fail=(key,n='')=>{throw Object.assign(Error(key),{subtitleKey:key,detail:n})};
  const pad=(v,n=2)=>String(v).padStart(n,'0');
  const stamp=(v,sep='.')=>[Math.floor(v/3600000),Math.floor(v/60000)%60,Math.floor(v/1000)%60].map(x=>pad(x)).join(':')+sep+pad(v%1000,3);
  function time(s){
    const p=String(s).trim().match(/^(?:(?:(\d+):)?(\d{1,2}):)?(\d+)(?:[.,](\d{1,3}))?$/);
    if(!p || p[2] && (+p[2]>59 || +p[3]>59))return NaN;
    return ((+(p[1]||0)*60+ +(p[2]||0))*60+ +p[3])*1000 + +(p[4]||'').padEnd(3,'0');
  }
  function validate(cues){
    cues.sort((a,b)=>a.start-b.start);
    cues.forEach(({start,end,text},i)=>{
      if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(end)||end<=start||end>359999999)fail('invalid',i+1);
      if(!text.trim()||/\n[ \t]*\n|\0/.test(text))fail('empty',i+1);
      if(i&&start<cues[i-1].end)fail('overlap',i+1);
    });
    return cues;
  }
  function decode(buf){
    const b=new Uint8Array(buf);
    const enc=b[0]===255&&b[1]===254?'utf-16le':b[0]===254&&b[1]===255?'utf-16be':'utf-8';
    try{return new TextDecoder(enc,{fatal:true}).decode(b)}catch{
      try{return new TextDecoder('gb18030',{fatal:true}).decode(b)}catch{fail('encoding')}
    }
  }
  const unescape=s=>s.replace(/<\/?(?:b|i|u|ruby|rt|c|v|lang)(?:[ .][^>]*)?>|<[\d:.]+>/gi,'')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi,(_,e)=>e.startsWith('#')?
      String.fromCodePoint(Number(e.slice(1).replace(/^x/i,'0x'))):({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '})[e.toLowerCase()]);
  function parse(text){
    const list=[], lines=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
    let i=0;
    while(i<lines.length){
      const line=lines[i].trim();
      if(!line){i++;continue}
      if(/^WEBVTT(?:\s|$)/.test(line)&&!i){i++;while(lines[i]?.trim()&&!lines[i].includes('-->'))i++;continue}
      if(/^(NOTE(?:\s|$)|STYLE$|REGION$)/.test(line)){while(lines[i]?.trim())i++;continue}
      if(!line.includes('-->') && lines[i+1]?.includes('-->'))i++;
      const m=lines[i].trim().match(/^(\S+)\s*-->\s*(\S+)(?:\s+.*)?$/);
      if(!m)fail('badFile',i+1);
      const start=time(m[1]),end=time(m[2]),body=[];
      i++;
      while(lines[i]?.trim()&&!lines[i].includes('-->')){
        if(/^\d+$/.test(lines[i])&&lines[i+1]?.includes('-->'))break;
        body.push(lines[i++]);
      }
      list.push({start,end,text:unescape(body.join('\n')).trim()});
    }
    if(!list.length)fail('badFile',1);
    return validate(list);
  }
  const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  function serialize(cues,format){
    if(!cues.length)fail('none');
    const srt=format==='srt', sep=srt?',':'.';
    const body=cues.map(({text,start,end},i)=>format==='txt'?text:
      (srt?(i+1)+'\n':'')+stamp(start,sep)+' --> '+stamp(end,sep)+'\n'+
      (srt?text:escape(text))).join(format==='txt'?'\n':'\n\n');
    return (format==='vtt'?'WEBVTT\n\n':'\ufeff')+(srt?body.replace(/\n/g,'\r\n')+'\r\n':body+'\n');
  }
  const attr=(n,name)=>n.attrs?.find(a=>a.name===name)?.value;
  function inspect(source,selection){
    const all=[];
    function visit(n){if(n.tagName)all.push(n);n.childNodes?.forEach(visit)}
    visit(__hfHtml.parse(source,{sourceCodeLocationInfo:true}));
    const root=all.find(n=>attr(n,'data-composition-id')!==undefined);
    if(!root?.sourceCodeLocation?.endTag)fail('root');
    const marked=all.filter(n=>attr(n,'data-hf-subtitle')==='1'),own=new Set(marked);
    const used=new Set(all.filter(n=>!own.has(n)&&n.parentNode===root).map(n=>Number(attr(n,'data-track-index')??(attr(n,'data-start')!=null?0:-1))).filter(Number.isInteger));
    const allRows=marked.map(n=>{
      const loc=n.sourceCodeLocation;
      if(n.parentNode!==root||!loc?.endTag||n.childNodes.some(c=>c.nodeName!=='#text'&&c.tagName!=='br'))fail('complex');
      const text=n.childNodes.map(c=>c.value??'\n').join('');
      const start=Math.round(+attr(n,'data-start')*1000), end=start+Math.round(+attr(n,'data-duration')*1000);
      const id=attr(n,'id'), lane=+attr(n,'data-track-index');
      if(!id||!Number.isInteger(lane)||!Number.isFinite(end))fail('complex');
      return {id,start,end,text,lane,loc,styleCode:attr(n,'data-hf-sub-style'),raw:source.slice(loc.startOffset,loc.endOffset)};
    }).sort((a,b)=>a.start-b.start);
    if(new Set(allRows.map(c=>c.id)).size!==allRows.length)fail('complex');
    const registry=attr(root,'data-hf-sub-tracks')||'';
    const saved=registry?JSON.parse(decodeURIComponent(registry)):[];
    if(!Array.isArray(saved)||saved.some(t=>!Number.isInteger(t.lane)||typeof t.name!=='string'))fail('complex');
    const lanes=new Set([...allRows.map(r=>r.lane),...saved.filter(t=>!used.has(t.lane)).map(t=>t.lane)]);
    let next=Math.max(-1,...used,...lanes)+1;
    if(!lanes.size)lanes.add(next++);
    const tracks=[...lanes].sort((a,b)=>a-b).map(lane=>{
      const meta=saved.find(t=>t.lane===lane);
      const members=allRows.filter(r=>r.lane===lane);
      return {lane,name:meta?.name||'',count:members.length};
    });
    const track=selection==='new'?next:tracks.find(t=>t.lane===selection)?.lane??tracks[0].lane;
    const rows=allRows.filter(r=>r.lane===track);
    const size=Math.max(16,Math.round((+attr(root,'data-height')||1080)*.053));
    const [px,color,pos,box,offset]=(rows[0]?.styleCode||'').split('|');
    const occupied=new Set(allRows.filter(r=>r.lane!==track).map(r=>{const p=(r.styleCode||'').split('|');return p[4]||({top:'7',bottom:'93',center:'50'})[p[2]]}));
    const slot=[93,80,67,54,41,28,15,7].find(y=>!occupied.has(String(y)))??93;
    const style={size:+px||size,color:color||'#ffffff',pos:pos||(slot<20?'top':'bottom'),box:box==='1',offset:offset?+offset:pos?({top:7,bottom:93,center:50})[pos]:slot};
    const duration=Math.round(Number(attr(root,'data-duration'))*1000);
    return {rows,track,tracks,next,allRows,registry,style,duration,root:root.sourceCodeLocation,signature:JSON.stringify([registry,allRows.map(r=>r.raw),[...used]])};
  }
  function render(style){
    const {size,color,pos,box,offset}=style;
    if(!Number.isFinite(+offset)||+offset<0||+offset>100)fail('styleError');
    if(!Number.isInteger(+size)||size<8||size>400||!/^#[\da-f]{6}$/i.test(color)||!['bottom','top','center'].includes(pos))fail('styleError');
    const css='position:absolute;z-index:9999;left:50%;width:max-content;max-width:90%;box-sizing:border-box;'+
      'transform:translate(-50%,'+(pos==='center'?'-50%':'0')+');'+(pos==='bottom'?'bottom:'+(100-offset):'top:'+Number(offset))+'%'+
      ';font:600 '+size+'px/1.28 "Segoe UI","Microsoft YaHei","Yu Gothic","Malgun Gothic",sans-serif;color:'+color+
      ';text-align:center;white-space:pre-line;overflow-wrap:anywhere;text-shadow:0 1px 3px #000,0 2px 6px #000,0 0 2px #000;pointer-events:none;'+
      (box?'background:rgba(0,0,0,.65);padding:.12em .38em;border-radius:.16em;':'');
    return {'data-hf-sub-style':[size,color,pos,+box,offset].join('|'),style:css};
  }
  function update(source,state,cues,style,options={}){
    const now=inspect(source,options.create?'new':state.track);
    if(state.signature!==now.signature)fail('conflict');
    if(options.create)style=now.style;
    validate(cues);
    const edits=[], additions=[],old=new Map(now.rows.map(r=>[r.id,r]));
    const edit=(loc,s)=>edits.push([loc.startOffset,loc.endOffset,s]);
    if(options.create||options.rename||options.remove||now.registry){
      const list=now.tracks.filter(t=>!options.remove||t.lane!==now.track).map(({lane,name})=>({lane,name:options.rename&&lane===now.track?options.name:name}));
      if(options.create)list.push({lane:now.track,name:options.name||''});
      const value='data-hf-sub-tracks="'+encodeURIComponent(JSON.stringify(list))+'"';
      const loc=now.root.attrs['data-hf-sub-tracks'];
      if(loc)edit(loc,value);
      else{const at=now.root.startTag.endOffset-1;edits.push([at,at,' '+value])}
    }
    const styleChange=JSON.stringify(style)!==JSON.stringify(now.style);
    for(const c of cues){
      const r=old.get(c.id);
      const timing={'data-start':c.start/1000,'data-duration':(c.end-c.start)/1000};
      const pair=([k,v])=>k+'="'+escape(String(v))+'"';
      if(!r){
        const uuid=crypto.randomUUID();
        additions.push('<div '+Object.entries({id:'hfsub-'+uuid,'data-hf-id':'hf-'+uuid,class:'clip','data-hf-subtitle':'1',
          'data-track-index':now.track,...timing,...render(style)}).map(pair).join(' ')+'>'+escape(c.text)+'</div>');
        continue;
      }
      old.delete(r.id);
      const attrs={...((r.start!==c.start||r.end!==c.end)?timing:{}),...(styleChange?render(style):{})};
      for(const entry of Object.entries(attrs)){
        const loc=r.loc.attrs[entry[0]];
        if(!loc)fail('complex');
        edit(loc,pair(entry));
      }
      if(r.text!==c.text)edits.push([r.loc.startTag.endOffset,r.loc.endTag.startOffset,escape(c.text)]);
    }
    for(const r of old.values())edit(r.loc,'');
    if(additions.length){
      const at=now.root.endTag.startOffset;
      edits.push([at,at,additions.join('')]);
    }
    const end=cues.at(-1)?.end||0;
    if(end>now.duration&&now.root.attrs['data-duration'])edit(now.root.attrs['data-duration'],'data-duration="'+end/1000+'"');
    let tail=source.length,parts=[];
    for(const [start,end,value] of edits.sort((a,b)=>b[0]-a[0])){
      parts.push(source.slice(end,tail),value);tail=start;
    }
    parts.push(source.slice(0,tail));
    return parts.reverse().join('');
  }
  return {time,stamp,parse,decode,serialize,inspect,update,validate,fail};
})();
