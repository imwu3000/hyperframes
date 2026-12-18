const __hfSubs=(()=>{
  const C=__hfSubCore, lang="__HF_LANG__", file='index.html';
  const t=(key,val='')=>lang[key][['zh-CN','en','ko','ja'].indexOf(document.documentElement.lang)]?.replace('␣',val)??lang[key][1];
  const message=e=>e.subtitleKey?t(e.subtitleKey,e.detail):t('failed')+' · '+e.message;
  const css=document.createElement('style');css.textContent="__HF_CSS__";document.head.append(css);
  const clipId=c=>[c?.domId,c?.id].find(id=>id?.startsWith('hfsub-'));
  const isTrack=els=>!!els?.length&&els.every(clipId);
  const formats=['srt','vtt','txt'];
  const seek=ms=>ee.getState().requestSeek(ms/1000);
  const Icon=({size=15,className})=><svg width={size} height={size} className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    <rect x="2" y="4" width="20" height="16" rx="3"/><path d="M5 12h4m2 0h8M5 16h9m2 0h3"/>
  </svg>;
  function restore(api,options){
    if(!options.panels.includes('subtitles')||api.getPanel('subtitles'))return;
    const catalog=api.getPanel('catalog')||api.getPanel('assets')||api.getPanel('compositions');
    if(!catalog)return;
    const active=catalog.group.activePanel,focused=api.activePanel;
    Iw(api,'subtitles',{referencePanel:catalog.id,direction:'within'});
    active?.api.setActive();focused?.api.setActive();
  }
  const display=(tracks,g)=>g.name||__hfLocale.translate('Subtitles')+' '+(tracks.indexOf(g)+1);
  let names=new Map();
  const listeners=new Set(),subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)};
  function publish(state){
    const lookup=new Map(state.tracks.map((g,i)=>[g.lane,{name:g.name,index:i+1}]));
    names=new Map(state.allRows.map(c=>[c.id,lookup.get(c.lane)]));listeners.forEach(fn=>fn());
  }
  function useTitle(els){
    __hfLocale.useLanguage();
    const entry=f.useSyncExternalStore(subscribe,()=>names.get(clipId(els?.[0])));
    return entry?.name||__hfLocale.translate('Subtitles')+(entry?' '+entry.index:'');
  }
  async function speech(shell,action,body={}){
    const res=await fetch('/api/hf-speech/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-HF-Speech':'studio'},
      body:JSON.stringify({...body,project:shell.projectId})});
    if(res.status===404)C.fail('restart');
    const data=await res.json();
    if(data.error)C.fail(lang[data.error]?data.error:'asrError');
    return data;
  }
  async function download(shell,fmt,lane,member){
    try{
      await shell.waitForPendingDomEditSaves();
      const {content}=await Xve(shell.projectId,file,'');
      const state=C.inspect(content,lane);
      if(member)lane=state.allRows.find(r=>r.id===member)?.lane;
      const track=state.tracks.find(g=>g.lane===lane);
      if(!track)C.fail('conflict');
      const rows=state.allRows.filter(r=>r.lane===lane);
      const data=C.serialize(rows,fmt);
      const a=document.createElement('a');
      const suffix=state.tracks.length>1?'-'+(state.tracks.indexOf(track)+1)+(track.name?'-'+track.name.replace(/[\\/:*?"<>|]/g,'_'):''):'';
      a.download=shell.projectId+suffix+'.'+fmt;
      a.href=URL.createObjectURL(new Blob([data],{type:(fmt==='vtt'?'text/vtt':'text/plain')+';charset=utf-8'}));
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(e){shell.showToast(message(e),'error')}
  }
  let pending=null,requestEdit=null,dirty=false;
  function Bridge(){
    const shell=Bo();
    const version=IA().refreshKey;
    f.useEffect(()=>{
      let active=true,timer;
      const load=()=>{clearTimeout(timer);timer=setTimeout(async()=>{
        try{const {content}=await Xve(shell.projectId,file,'');if(active)publish(C.inspect(content))}catch{}
      },120)};
      load();window.addEventListener('hf-main-saved',load);
      return ()=>{active=false;clearTimeout(timer);window.removeEventListener('hf-main-saved',load)};
    },[shell.projectId,version]);
    f.useEffect(()=>{
      let menu;
      const close=()=>{menu?.remove();menu=null};
      const outside=e=>{if(!menu?.contains(e.target))close()};
      const keys=e=>{if(e.key==='Escape')close()};
      function context(e){
        close();
        const clip=e.target.closest?.('[data-hf-sub-clip]');
        if(e.shiftKey||(!clip&&!e.target.closest?.('[data-timeline-row]')?.querySelector('[data-hf-sub-row]')))return;
        e.preventDefault();e.stopImmediatePropagation();
        const id=clip?.dataset.hfSubClip,member=id||e.target.closest('[data-timeline-row]').querySelector('[data-hf-sub-row]').dataset.hfSubRow;
        menu=document.createElement('div');menu.className='hf-sub-menu';menu.setAttribute('role','menu');
        const add=(label,fn)=>{
          const b=document.createElement('button');b.textContent=label;b.setAttribute('role','menuitem');
          b.onclick=()=>{close();fn()};menu.appendChild(b);
        };
        add(t('edit'),()=>{
          gr.getState().activatePanel('subtitles');
          if(!dirty){pending={member,edit:!!id};requestEdit?.()}
        });
        for(const fmt of formats)add(t('export')+' · '+fmt.toUpperCase(),()=>{
          if(dirty)shell.showToast(t('draft'),'error');else download(shell,fmt,null,member)
        });
        document.body.appendChild(menu);
        menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-menu.offsetWidth-6))+'px';
        menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-menu.offsetHeight-6))+'px';
        menu.firstChild.focus();
      }
      window.addEventListener('contextmenu',context,true);
      window.addEventListener('pointerdown',outside,true);window.addEventListener('keydown',keys,true);
      window.addEventListener('blur',close);
      return ()=>{close();window.removeEventListener('contextmenu',context,true);
        window.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',keys,true);
        window.removeEventListener('blur',close)};
    },[shell]);
    return null;
  }
  function Cue({c,i,edit}){
    const node=f.useRef(null);
    const active=ee(s=>s.currentTime*1000>=c.start&&s.currentTime*1000<c.end);
    f.useEffect(()=>{
      if(active&&ee.getState().isPlaying&&!dirty&&!node.current?.parentElement.matches(':hover'))
        node.current?.scrollIntoView({block:'nearest'});
    },[active]);
    return <div ref={node} className={'hfs-cue'+(active?' playing':'')} data-cue={c.id}>
      <button className="hfs-seek" onClick={()=>seek(c.start)} title={C.stamp(c.start)+' → '+C.stamp(c.end)}>▷ {C.stamp(c.start).replace(/^00:/,'')}</button>
      <button className="hfs-line" onClick={edit} title={c.text}><small>{i+1}</small> {c.text}</button>
    </div>
  }
  function Panel({recordEdit,reload}){
    __hfLocale.useLanguage();
    const shell=Bo(),fm=SA(),visible=gr(s=>s.visiblePanels.has('subtitles')),refresh=IA().refreshKey;
    const [model,setModel]=f.useState(null),[mode,setMode]=f.useState(''),[draft,setDraft]=f.useState({}),
      [status,info]=f.useState(''),[busy,setBusy]=f.useState(false),[query,search]=f.useState('');
    const picker=f.useRef(null),textBox=f.useRef(null),seq=f.useRef(0),lock=f.useRef(false);
    const selected=f.useRef(),running=f.useRef(null);
    const [job,progress]=f.useState(null);
    const active=model?.tracks.find(g=>g.lane===model.track);
    const choose=(source,lane)=>{
      const state=C.inspect(source,lane);selected.current=state.track;
      setModel(state);publish(state);return state;
    };
    const rows=model?.rows||[], main=!shell.activeCompPath||shell.activeCompPath===file;
    const error=e=>info(message(e));
    const reading=async()=>{
      const n=++seq.current;
      const {content}=await Xve(shell.projectId,file,'');
      if(seq.current!==n||lock.current)return;
      let state=C.inspect(content,selected.current);
      if(pending){
        const c=state.allRows.find(r=>r.id===pending.member),edit=pending.edit;
        pending=null;
        if(c){state=C.inspect(content,c.lane);if(edit)open(c)}
      }
      selected.current=state.track;
      setModel(prev=>prev?.track===state.track&&prev.signature===state.signature&&prev.duration===state.duration?prev:state);
    };
    function open(c){
      setDraft({...c,from:C.stamp(c.start),to:C.stamp(c.end)});setMode('edit');info('');
      seek(c.start);
    }
    f.useEffect(()=>{
      dirty=!!mode||busy;
      return ()=>{dirty=false};
    },[mode,busy]);
    f.useEffect(()=>{
      if(mode||busy||!main||!visible)return;
      let timer;
      const sync=()=>{clearTimeout(timer);timer=setTimeout(()=>reading().catch(error),160)};
      const stop=ee.subscribe((a,b)=>{if(a.elements!==b.elements)sync()});
      requestEdit=()=>reading().catch(error);requestEdit();
      window.addEventListener('hf-main-saved',sync);window.addEventListener('focus',sync);
      return ()=>{seq.current++;requestEdit=null;stop();clearTimeout(timer);window.removeEventListener('hf-main-saved',sync);window.removeEventListener('focus',sync)};
    },[shell.projectId,visible,main,refresh,mode,busy]);
    async function save(cues,style=model.style,options={}){
      if(lock.current)return;
      lock.current=true;setBusy(true);info('');
      try{
        C.validate(cues);
        const end=cues.at(-1)?.end;
        if(end>model.duration&&!confirm(t('extend',C.stamp(end))))return;
        await shell.waitForPendingDomEditSaves();
        let next;
        const changed=await $u({projectId:shell.projectId,label:t('edit'),readFile:fm.readProjectFile,writeFile:fm.writeProjectFile,recordEdit,
          files:{[file]:source=>next=C.update(source,model,cues,style,options)}});
        if(changed.length)reload();
        choose(next,options.create?model.next:model.track);setMode('');search('');info(t('saved'));
      }catch(e){error(e)}finally{lock.current=false;setBusy(false)}
    }
    const newTrack=(name,cues=[])=>save(cues,model.style,{create:true,name:name.trim().slice(0,40)});
    async function setupSpeech(){
      setBusy(true);info('');
      try{
        await shell.waitForPendingDomEditSaves();
        const data=await speech(shell,'list');
        if(!data.options.length)C.fail('noAudio');
        show('speech',{...data,source:data.options[0].key,lang:'',device:'auto'});
      }catch(e){error(e)}finally{setBusy(false)}
    }
    const stopSpeech=()=>{
      const token=running.current;
      if(!token)return;
      token.stopped=true;
      if(token.id)speech(shell,'cancel',{id:token.id}).catch(()=>{});
    };
    f.useEffect(()=>()=>stopSpeech(),[]);
    async function recognize(){
      if(running.current)return;
      const token=running.current={};
      setBusy(true);progress({progress:0});info('');
      try{
        const {hash,source,lang,device}=draft;
        token.id=(await speech(shell,'start',{hash,source,lang,device})).id;
        if(token.stopped){stopSpeech();return}
        while(!token.stopped){
          await new Promise(resolve=>setTimeout(resolve,500));
          if(token.stopped)break;
          const result=await speech(shell,'status',{id:token.id});
          if(token.stopped)break;
          progress(result);
          if(!result.done)continue;
          C.validate(result.cues);
          const name=({zh:'中文',en:'English',ko:'한국어',ja:'日本語'})[result.language]||result.language.toUpperCase();
          show('result',{name,cues:result.cues,engine:result.engine,hash});
          break;
        }
      }catch(e){if(!token.stopped){stopSpeech();error(e)}}
      finally{running.current=null;progress(null);setBusy(false)}
    }
    async function acceptSpeech(){
      try{
        if((await speech(shell,'list')).hash!==draft.hash)C.fail('changedAudio');
        if(rows.length||model.tracks.length>1||active.name)await newTrack(draft.name,draft.cues);
        else await save(draft.cues,model.style,{rename:true,name:draft.name});
      }catch(e){error(e)}
    }
    async function load(file){
      if(!file||busy||mode||!model||!main)return;
      try{
        const cues=C.parse(C.decode(await file.arrayBuffer()));
        if(rows.length){setDraft({cues,name:file.name});setMode('import');info('')}
        else await save(cues);
      }catch(e){error(e)}
    }
    function add(){
      const start=Math.round(ee.getState().currentTime*1000);
      if(rows.some(c=>c.start<=start&&c.end>start))return info(t('inside'));
      const end=Math.min(start+2500,rows.find(c=>c.start>start)?.start??Infinity,model.duration>start?model.duration:Infinity);
      open({start,end,text:''});
    }
    function apply(join=false){
      const i=rows.findIndex(r=>r.id===draft.id),next=rows[i+1];
      const c={id:draft.id,start:C.time(draft.from),end:C.time(draft.to),text:draft.text.trim()};
      if(join){c.end=next.end;c.text+='\n'+next.text}
      save([...rows.filter((r,j)=>i!==j&&(!join||j!==i+1)),c]);
    }
    function split(){
      const at=textBox.current.selectionStart;
      const left=draft.text.slice(0,at).trim(),right=draft.text.slice(at).trim();
      if(!left||!right)return info(t('cursor'));
      const start=C.time(draft.from),end=C.time(draft.to),head=Math.round(ee.getState().currentTime*1000);
      const cut=head>start&&head<end?head:Math.round(start+(end-start)*at/draft.text.length);
      save([...rows.filter(c=>c.id!==draft.id),{id:draft.id,start,end:cut,text:left},{start:cut,end,text:right}]);
    }
    const field=(k,props={})=>({value:draft[k]??'',onChange:e=>setDraft({...draft,[k]:e.target.value}),...props});
    const show=(m,init={})=>{setMode(m);setDraft(init);info('')};
    const cancel=<button onClick={()=>show('')}>{t('cancel')}</button>;
    return <section className="hf-subs" onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'&&!busy)show('')}}
      onDragOver={e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();e.stopPropagation()}}}
      onDrop={e=>{e.preventDefault();e.stopPropagation();load(e.dataTransfer.files[0])}}>
      <input hidden type="file" ref={picker} accept=".srt,.vtt" onChange={e=>{load(e.target.files[0]);e.target.value=''}}/>
      <fieldset disabled={busy||!model||!main}>
        {!mode&&model&&<div className="hfs-bar hfs-track">
          <select data-sub="track" aria-label={t('track')} value={model.track} onChange={e=>{
            selected.current=Number(e.target.value);search('');info('');reading().catch(error);
          }}>{model.tracks.map(g=><option key={g.lane} value={g.lane}>{display(model.tracks,g)} · {g.count}</option>)}</select>
          <button data-sub="new" onClick={()=>show('new',{name:''})}>＋ {t('track')}</button>
          <button data-sub="rename" onClick={()=>show('rename',{name:active.name})}>{t('manage')}</button>
        </div>}
        {(mode==='new'||mode==='rename')&&<>
          <input className="hfs-wide" autoFocus placeholder={t('name')} maxLength={40} {...field('name')}/>
          <div className="hfs-bar">
            <button className="primary" data-sub="confirm" onClick={()=>mode==='new'?newTrack(draft.name):save(rows,model.style,{rename:true,name:draft.name.trim()})}>{t('save')}</button>
            {cancel}
            {mode==='rename'&&model.tracks.length>1&&<button className="danger" data-sub="remove" onClick={()=>confirm(t('removeConfirm',display(model.tracks,active)))&&save([],model.style,{remove:true})}>{t('remove')}</button>}
          </div>
        </>}
        {!mode&&<div className="hfs-bar">
          <button className="primary" data-sub="import" onClick={()=>picker.current.click()}>＋ {t('import')}</button>
          <button data-sub="add" onClick={add}>{t('add')}</button>
          <select aria-label={t('export')} disabled={!rows.length} value="" onChange={e=>download(shell,e.target.value,model.track)}>
            <option disabled value="">{t('export')}</option>{formats.map(x=><option value={x} key={x}>{x.toUpperCase()}</option>)}
          </select>
        </div>}
        {!mode&&<button className="hfs-asr" data-sub="speech" onClick={setupSpeech}>♫　{t('asr')}　·　{t('local')}</button>}
        {mode==='speech'&&!job&&<>
          <strong>{t('asr')}</strong>
          <select aria-label={t('source')} className="hfs-wide" {...field('source')}>
            {draft.options.map(g=><option key={g.key} value={g.key}>{t(g.tag)} {g.lane+1} · {g.title} ({g.count}) {g.muted?t('muted'):''}</option>)}
          </select>
          <div className="hfs-bar">
            <select {...field('lang')} aria-label={t('language')}><option value="">{t('auto')}</option>
              <option value="zh">简体中文</option><option value="en">English</option><option value="ja">日本語</option><option value="ko">한국어</option></select>
            <select {...field('device')} aria-label="GPU / CPU"><option value="auto">GPU / CPU</option><option value="cpu">CPU</option></select>
          </div>
          <div className="hfs-bar"><button className="primary" data-sub="start" onClick={recognize}>{t('startAsr')}</button>{cancel}</div>
        </>}
        {mode==='result'&&<>
          <strong>{t('asr')} · {draft.cues.length} · {draft.engine.toUpperCase()}</strong>
          <input className="hfs-wide" placeholder={t('name')} maxLength={40} {...field('name')}/>
          <div className="hfs-results">{draft.cues.map(c=><div key={c.start}>{C.stamp(c.start)}　{c.text}</div>)}</div>
          <div className="hfs-bar"><button className="primary" data-sub="accept" onClick={acceptSpeech}>{t('toNew')}</button>{cancel}</div>
        </>}
        {mode==='edit'&&<>
          <div className="hfs-bar"><input aria-label={t('start')} {...field('from')}/>→<input aria-label={t('end')} {...field('to')}/></div>
          <textarea ref={textBox} autoFocus rows="2" placeholder={t('text')} {...field('text')} onKeyDown={e=>{if(e.ctrlKey&&e.key==='Enter')apply()}}/>
          <div className="hfs-bar"><button data-sub="save" className="primary" onClick={()=>apply()}>{t('save')}</button>{cancel}
            <button title={t('cursor')} onClick={split}>{t('split')}</button>
            {draft.id&&draft.id!==rows.at(-1).id&&<button onClick={()=>apply(true)}>{t('join')}</button>}
            {draft.id&&<button className="danger" onClick={()=>save(rows.filter(r=>r.id!==draft.id))}>{t('delete')}</button>}</div>
        </>}
        {mode==='import'&&<><div>{draft.name} · {draft.cues.length}</div><div className="hfs-bar">
          <button className="primary" data-sub="newImport" onClick={()=>newTrack(draft.name.replace(/\.[^.]+$/,''),draft.cues)}>{t('toNew')}</button>
          <button onClick={()=>save([...rows,...draft.cues])}>{t('append')}</button><button onClick={()=>save(draft.cues)}>{t('replace')}</button>{cancel}
        </div></>}
        {mode==='style'&&<>
          <div className="hfs-bar">{t('size')}<input type="number" min="8" max="400" {...field('size')}/>
            <input type="color" title={t('color')} {...field('color')}/>
            <select value={draft.pos} onChange={e=>setDraft({...draft,pos:e.target.value,offset:({bottom:93,center:50,top:7})[e.target.value]})}>{['bottom','center','top'].map(p=><option key={p} value={p}>{t(p)}</option>)}</select>
            <label><input type="checkbox" checked={draft.box} onChange={e=>setDraft({...draft,box:e.target.checked})}/> {t('box')}</label>
          </div><div className="hfs-bar">{t('vertical')}<input type="range" min="1" max="99" {...field('offset')}/>{draft.offset}%</div>
          <div className="hfs-bar"><button className="primary" onClick={()=>save(rows,draft)}>{t('apply')}</button>{cancel}</div>
        </>}
        {mode==='shift'&&<div className="hfs-bar">{t('offset')}<input type="number" step="0.1" {...field('delta')}/>
          <button className="primary" onClick={()=>{const d=Math.round(+draft.delta*1000);save(rows.map(c=>({...c,start:c.start+d,end:c.end+d})))}}>{t('apply')}</button>{cancel}</div>}
        {!mode&&rows.length>0&&<div className="hfs-bar">
          <input type="search" placeholder={t('search')} value={query} onChange={e=>search(e.target.value)}/>
          <button onClick={()=>show('style',model.style)}>{t('style')}</button>
          <button onClick={()=>show('shift',{delta:0})}>{t('shift')}</button>
          <button onClick={()=>confirm(t('clearConfirm'))&&save([])}>{t('clear')}</button>
        </div>}
      </fieldset>
      {job&&<div className="hfs-bar"><progress value={job.progress} max="100"/>{job.progress}% {job.engine?.toUpperCase()}<button data-sub="stop" onClick={stopSpeech}>{t('cancel')}</button></div>}
      {!job&&(!main||status||busy)&&<div role="status" className={busy||status===t('saved')?'':'danger'}>{!main?t('main'):busy?t('busy'):status}</div>}
      {main&&(rows.length?<><div className="hfs-list">{rows.map((c,i)=>c.text.toLowerCase().includes(query.toLowerCase())?
        <Cue key={c.id} c={c} i={i} edit={()=>mode?info(t('draft')):open(c)}/>:null)}</div>
        <footer>{rows.length} · {t('tip')}</footer></>:!mode&&<div className="hfs-empty"><Icon size={32}/><strong>{t('none')}</strong><p>{t('hint')}</p></div>)}
    </section>
  }
  return {Bridge,Panel,Icon,restore,clipId,isTrack,useTitle};
})();
