const __hfVoiceCore=(()=>{
  const attr=(n,key)=>n.attrs.find(x=>x.name===key)?.value;
  const fail=key=>{throw Object.assign(new Error(key),{voiceKey:key})};
  const ms=x=>Math.round(1000*Number(x));
  function inspect(source){
    let root;
    function visit(n){
      if(root)return;
      if(n.tagName&&attr(n,'data-composition-id')!==undefined){root=n;return}
      n.childNodes?.forEach(visit);
    }
    visit(__hfHtml.parse(source,{sourceCodeLocationInfo:true}));
    if(!root?.sourceCodeLocation?.endTag)fail('main');
    const rows=[],lanes=new Set(),used=new Set(),other=new Set();
    const reserved=attr(root,'data-hf-sub-tracks');
    if(reserved)for(const t of JSON.parse(decodeURIComponent(reserved)))used.add(t.lane);
    for(const n of root.childNodes){
      if(!n.tagName)continue;
      const lane=Number(attr(n,'data-track-index')??0);
      if(!Number.isInteger(lane)||lane<0)continue;
      const info=attr(n,'data-hf-tts');
      if(!info&&attr(n,'data-track-index')==null&&attr(n,'data-start')==null)continue;
      used.add(lane);
      const draft=n.tagName==='div'&&attr(n,'data-hf-tts-draft')==='1';
      if(!info||(!draft&&n.tagName!=='audio')){other.add(lane);continue}
      const id=attr(n,'id'),start=ms(attr(n,'data-start')),duration=ms(attr(n,'data-duration'));
      const loc=n.sourceCodeLocation;
      if(!loc?.endTag||!id||!Number.isSafeInteger(start+duration))fail('changed');
      const config=JSON.parse(decodeURIComponent(info));
      rows.push({id,lane,start,duration,end:start+duration,config,loc,draft,src:attr(n,'src'),hf:attr(n,'data-hf-id'),raw:source.slice(loc.startOffset,loc.endOffset)});
      lanes.add(lane);
    }
    rows.sort((a,b)=>a.start-b.start);
    return {rows,lanes:[...lanes].sort((a,b)=>a-b),other,next:Math.max(-1,...used)+1,
      duration:ms(attr(root,'data-duration')||0),loc:root.sourceCodeLocation};
  }
  function update(source,plan){
    const model=inspect(source),{old,config,start,src,duration,remove}=plan;
    const current=old&&model.rows.find(c=>c.id===old.id);
    if(old&&(!current||old.raw!==current.raw))fail('changed');
    if(remove){
      if(!current)fail('changed');
      return source.slice(0,current.loc.startOffset)+source.slice(current.loc.endOffset);
    }
    const lane=plan.lane==='new'?model.next:Number(plan.lane);
    if(!Number.isSafeInteger(lane)||lane<0||model.other.has(lane)||plan.lane!=='new'&&!model.lanes.includes(lane))fail('changed');
    if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(duration)||duration<1||start+duration>359999999)fail('badTime');
    if(model.rows.some(c=>c.id!==old?.id&&c.lane===lane&&start<c.end&&start+duration>c.start))fail('overlap');
    if(!valid(src))fail('invalid');
    const uuid=crypto.randomUUID(),changes=[];
    const attrs={'data-start':start/1000,'data-duration':duration/1000,'data-track-index':lane,src,
      'data-hf-tts':encodeURIComponent(JSON.stringify(config)),'data-label':config.text.trim().slice(0,50)};
    const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const pair=([k,v])=>k+'="'+esc(v)+'"';
    const edit=(loc,s)=>changes.push([loc.startOffset,loc.endOffset,s]);
    const insert=(i,s)=>changes.push([i,i,s]);
    if(current?.draft)edit(current.loc,tag({...current,config,start,lane,duration,src,draft:false}));
    else if(current){
      const missing=[];
      for(const [k,v] of Object.entries(attrs)){
        const loc=current.loc.attrs[k];
        if(loc)edit(loc,pair([k,v]));else missing.push(pair([k,v]));
      }
      if(missing.length)insert(current.loc.startTag.endOffset-1,' '+missing.join(' '));
      for(const k of ['data-media-start','data-playback-start','data-playback-rate','data-media-duration','data-source-duration']){
        if(current.loc.attrs[k])edit(current.loc.attrs[k],'');
      }
    }else{
      insert(model.loc.endTag.startOffset,'<audio '+Object.entries({id:'hftts-'+uuid,'data-hf-id':'hf-'+uuid,class:'clip',...attrs}).map(pair).join(' ')+'></audio>');
    }
    if(start+duration>model.duration){
      const length='data-duration="'+(start+duration)/1000+'"';
      const pos=model.loc.attrs['data-duration'];
      if(pos)edit(pos,length);else insert(model.loc.startTag.endOffset-1,' '+length);
    }
    for(const [a,b,s] of changes.sort((x,y)=>y[0]-x[0]))source=source.slice(0,a)+s+source.slice(b);
    return source;
  }
  const valid=s=>/^assets\/voice\/qwen-[a-f0-9-]+\.wav$/.test(s);
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  function tag(row){
    const {config,start,lane,duration,src,draft,id,hf}=row;
    if(!draft&&!valid(src))fail('invalid');
    if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(duration)||duration<1||start+duration>359999999)fail('badTime');
    const type=draft?'div':'audio';
    const attrs={id,'data-hf-id':hf||'hf-'+crypto.randomUUID(),class:'clip','data-start':start/1000,'data-duration':duration/1000,
      'data-track-index':lane,...(draft?{'data-hf-tts-draft':'1','aria-hidden':'true',style:'position:absolute;left:0;top:0;width:1px;height:1px;pointer-events:none;opacity:0'}:{src}),
      'data-hf-tts':encodeURIComponent(JSON.stringify(config)),
      'data-label':(draft?'◌ ':'')+Array.from(config.text.trim()).slice(0,54).join('')};
    return '<'+type+' '+Object.entries(attrs).map(([k,v])=>k+'="'+escape(v)+'"').join(' ')+'></'+type+'>';
  }
  function estimate(cfg){
    const str=cfg.text.trim(),wide=(str.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)||[]).length;
    return Math.round(Math.max(1.1,(.28+wide/4.4+(str.length-wide)/14)/cfg.speed)*10)*100;
  }
  function apply(source,m,changes,end){
    if(end>m.duration){
      const loc=m.loc.attrs['data-duration'],at=m.loc.startTag.endOffset-1;
      changes.push([loc?.startOffset??at,loc?.endOffset??at,(loc?'':' ')+'data-duration="'+end/1000+'"']);
    }
    for(const [a,b,s] of changes.sort((x,y)=>y[0]-x[0]))source=source.slice(0,a)+s+source.slice(b);
    return source;
  }
  function queue(source,{old,start,lane,configs}){
    const m=inspect(source),prev=old&&m.rows.find(r=>r.id===old.id);
    if(old&&(!prev?.draft||prev.raw!==old.raw))fail('changed');
    const l=lane==='new'?m.next:Number(lane);
    if(m.other.has(l)||lane!=='new'&&!m.lanes.includes(l))fail('changed');
    if(!configs.length)fail('empty');
    let end=start;
    const rows=configs.map((config,i)=>{
      const duration=prev&&i===0?prev.duration:estimate(config);
      const r={config,id:prev&&i===0?prev.id:'hftts-'+crypto.randomUUID(),hf:i===0?prev?.hf:null,draft:true,start:end,duration,lane:l};
      end+=duration;
      return r;
    });
    if(m.rows.some(c=>c.lane===l&&c.id!==old?.id&&start<c.end&&end>c.start))fail('overlap');
    const at=m.loc.endTag.startOffset;
    const html=apply(source,m,[[prev?.loc.startOffset??at,prev?.loc.endOffset??at,rows.map(tag).join('')]],end);
    return {html,end,lane:l};
  }
  // Apply the reviewed speakers to the drafts before starting inference. Keep
  // custom timeline attributes, and reject edits made while the dialog was open.
  function assignSpeakers(source,reviewed,choices,allowed){
    const m=inspect(source),pending=m.rows.filter(r=>r.draft),changes=[];
    if(pending.length!==reviewed.length)fail('changed');
    pending.forEach((row,i)=>{
      if(row.raw!==reviewed[i].raw)fail('changed');
      const speaker=choices[row.id];
      if(speaker===undefined||speaker===row.config.speaker)return;
      if(row.config.mode!=='builtin'||!allowed.includes(speaker))fail('invalid');
      const loc=row.loc.attrs['data-hf-tts'];
      const config={...row.config,speaker,profile:''};
      changes.push([loc.startOffset,loc.endOffset,'data-hf-tts="'+encodeURIComponent(JSON.stringify(config))+'"']);
    });
    return apply(source,m,changes,m.duration);
  }
  // A chain of adjacent placeholders flows with the spoken duration. Real audio is never pushed.
  function resolve(source,results){
    const m=inspect(source),changes=[];
    let end=m.duration,matched=0,moved=0,free=m.next;
    for(const lane of m.lanes){
      const all=m.rows.filter(r=>r.lane===lane),fixed=all.filter(r=>!r.draft);
      let cursor=0,previous=null;
      for(const row of all){
        if(!row.draft){cursor=Math.max(cursor,row.end);previous=null;continue}
        const out=results.get(row.id);
        if(out&&row.raw!==out.old.raw)fail('changed');
        if(out)matched++;
        const n=out?{...row,config:out.config,src:out.src,draft:false,duration:out.duration}:{...row};
        n.start=previous&&Math.abs(previous.end-row.start)<=2?cursor:Math.max(cursor,row.start);
        if(fixed.some(x=>n.start<x.end&&n.start+n.duration>x.start)||m.other.has(lane)){
          if(!out&&n.start===row.start){previous=row;cursor=row.end;continue}
          n.lane=free++;n.start=row.start;moved++;
        }
        if(out||n.lane!==lane||n.start!==row.start){
          changes.push([row.loc.startOffset,row.loc.endOffset,tag(n)]);
          end=Math.max(end,n.start+n.duration);
        }
        cursor=n.lane===lane?n.start+n.duration:Math.max(cursor,row.end);
        previous=row;
      }
    }
    if(matched!==results.size)fail('changed');
    return {html:apply(source,m,changes,end),end,moved};
  }
  function ripple(source,plan){
    const m=inspect(source),clip=m.rows.find(r=>r.id===plan.old.id);
    if(!clip||clip.raw!==plan.old.raw||clip.lane!==Number(plan.lane)||plan.start!==clip.start)fail('changed');
    let edge=plan.start+plan.duration,count=0;
    const edits=[];
    for(const r of m.rows){
      if(r.lane!==clip.lane||r.id===clip.id||r.start<clip.start)continue;
      if(r.start>=edge)break;
      const a=r.loc.attrs['data-start'];
      if(!a)fail('changed');
      edits.push([a.startOffset,a.endOffset,'data-start="'+edge/1000+'"']);
      edge+=r.duration;count++;
    }
    if(edge>359999999)fail('badTime');
    return {html:update(apply(source,m,edits,edge),plan),count};
  }
  // Never inherit a batch parameter from the open editor. Consent is per run,
  // and the reference and its transcript belong to the saved clone profile.
  function batchConfig(row,bank,authorized){
    if(!row.draft)fail('changed');
    const v={...row.config,transcript:'',consent:false};
    if(v.mode==='clone'){
      if(!authorized)fail('consent');
      const profile=bank.find(p=>p.id===v.profile&&p.settings.mode==='clone');
      if(!profile)fail('noProfile');
      v.transcript=profile.settings.transcript||'';
      v.consent=true;
    }
    return v;
  }
  return {inspect,update,fail,queue,resolve,valid,estimate,ripple,assignSpeakers,batchConfig};
})();
