const __hfVoice=(()=>{
 const C=__hfVoiceCore,S=__hfSubCore,lang="__VOICE_LANG__",file='index.html';
 const t=key=>lang[key]?.[['zh-CN','en','ko','ja'].indexOf(document.documentElement.lang)]||lang[key]?.[1]||key;
 const css=document.createElement('style');css.textContent="__VOICE_CSS__";document.head.appendChild(css);
 const clipId=c=>[c?.domId,c?.id].find(x=>x?.startsWith('hftts-'));
 const isTrack=els=>!!els?.length&&els.every(clipId);
 const subs=new Set(),watch=cb=>{subs.add(cb);return ()=>subs.delete(cb)};
 let indices=new Map(),members=new Map(),playing=null;
 function publish(state){
   members=new Map(state.rows.map(c=>[c.id,c]));
   indices=new Map(state.rows.map(c=>[c.id,(c.draft?-1:1)*(state.lanes.indexOf(c.lane)+1)]));
   subs.forEach(cb=>cb());
 }
 function useTitle(els){
   __hfLocale.useLanguage();
   const i=f.useSyncExternalStore(watch,()=>indices.get(clipId(els?.[0])));
   return i?(i<0?t('draft'):__hfLocale.translate('Voiceover'))+' '+Math.abs(i):t('track');
 }
 const Icon=({size=15,className})=><svg width={size} height={size} className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 10v4m4-8v12M11 3v18m4-13v8m4-10v12m3-8v4"/></svg>;
 function restore(api,options){
   if(!options.panels.includes('voiceover')||api.getPanel('voiceover'))return;
   const near=api.getPanel('subtitles')||api.getPanel('catalog')||api.getPanel('assets');
   if(!near)return;
   const active=near.group.activePanel,focus=api.activePanel;
   Iw(api,'voiceover',{referencePanel:near.id,direction:'within'});
   active?.api.setActive();focus?.api.setActive();
 }
 async function api(project,action,data={},sample){
   const form=new FormData();form.set('data',JSON.stringify({project,...data}));
   if(sample)form.set('sample',sample);
   const r=await fetch('/api/hf-tts/'+action,{method:'POST',body:form,headers:{'X-HF-TTS':'studio'}});
   if(r.status===404||r.headers.get('content-type')?.includes('text/html'))C.fail('restart');
   if(action==='preview'&&r.ok)return r.blob();
   const j=await r.json();
   if(j.error)C.fail(j.error);
   return j;
 }
 let pending=null,trigger=null;
 function openEditor(id,action='edit'){
   pending={member:id,action};gr.getState().activatePanel('voiceover');trigger?.();
 }
 function solo(e){
   if(playing&&playing!==e.currentTarget)playing.pause();
   playing=e.currentTarget;
   const state=ee.getState();
   if(state.isPlaying)state.requestPlayback(false);
 }
 function Player({src,kind}){
   const [broken,failed]=f.useState(false);
   const ref=f.useRef(null);
   f.useEffect(()=>{
     const el=ref.current;
     return ()=>{el?.pause();if(playing===el)playing=null};
   },[src]);
   return <>{broken&&<small className="danger">{t('unavailable')}</small>}
     <audio ref={ref} controls autoPlay={kind==='list-audio'} preload="metadata" data-voice={kind} onPlay={solo} onError={()=>failed(true)} src={src}/>
   </>;
 }
 function playback(project,src){
   return '/api/projects/'+encodeURIComponent(project)+'/preview/'+src;
 }
 function Design({selection,project}){
   __hfLocale.useLanguage();
   const id=selection?.element?.id||selection?.id;
   const member=f.useSyncExternalStore(watch,()=>members.get(id));
   if(!member||!project||!id?.startsWith('hftts-'))return null;
   const {config,src,draft}=member;
   return <section className="hf-voice-design" data-voice="design-player" data-draft={draft?'yes':'no'}>
     <header><Icon/><strong>{draft?t('draft'):t('replay')}</strong>
       <small>{draft?'≈ ':''}{(member.duration/1000).toFixed(2)} s</small>
       <button data-voice="design-edit" onClick={()=>openEditor(id)}>{t('edit')}</button></header>
     <div title={config.text}>{config.text}</div>
     <small data-voice="actual" title={details(config)}>{voiceName(config,true)} · {details(config)}</small>
     {!draft&&C.valid(src)&&<Player key={src} kind="replay" src={playback(project,src)}/>}
     {!draft&&<Generation member={member}/>}
   </section>;
 }
 function Generation({member}){
   const c=member.config,g=c.generation;
   const fields=[
     [t('segment'),S.stamp(member.start)+' – '+S.stamp(member.end)],
     [t('mode'),t(c.mode)+(c.mode==='builtin'?' · '+voiceName(c,true):'')],
     [t('language'),t('languages').split('|')[languages.indexOf(c.language)]],
     [t('speed'),c.speed.toFixed(2)+'×'],
     [t('design'),c.mode==='design'&&c.design],
     [t('toneLabel'),c.mode!=='clone'&&(c.tone||t('normal'))],
     [t('device'),(c.device==='cpu'?'CPU':t('auto'))+(g?.device?' · '+g.device.toUpperCase():'')],
     [t('model'),g?.model],
     [t('originalDuration'),g?.duration?(g.duration/1000).toFixed(3)+' s':null],
     [t('sourceFile'),member.src]
   ];
   return <details className="hf-v-generated" data-voice="generation"><summary>{t('generation')}</summary>
     <dl>{fields.filter(([,value])=>value).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
   </details>;
 }
 function generatedSettings(v,device,duration){
   const {consent,transcript,generation,...settings}=v;
   const kind={builtin:'CustomVoice',design:'VoiceDesign',clone:'Base'}[v.mode];
   return {...settings,generation:{model:'Qwen3-TTS-12Hz-1.7B-'+kind,device,duration}};
 }
 function Reference({sample,profile,select}){
   const picker=f.useRef(null);
   const [url,source]=f.useState('');
   f.useEffect(()=>{
     if(!sample){source('');return}
     const src=URL.createObjectURL(sample);source(src);
     return ()=>URL.revokeObjectURL(src);
   },[sample]);
   return <div className="hf-v-reference">
     <input hidden ref={picker} data-voice="sample" type="file" accept=".wav,.mp3,.m4a,.flac,.aac,.ogg,.webm"
       onChange={e=>{const s=e.target.files?.[0];e.target.value='';if(s)select(s)}}/>
     <div className="hfs-bar"><button className="hf-v-ref" type="button" data-voice="choose" onClick={()=>picker.current.click()}>
       {sample||profile?t('changeRef'):t('chooseRef')}</button>
       {sample&&<button type="button" onClick={()=>select(null)}>{t('clear')}</button>}</div>
     <small>{sample?.name||profile?.name||t('reference')}</small>
     {url&&<Player key={url} kind="reference" src={url}/>}
   </div>;
 }
 function Bridge(){
   const shell=Bo();
   const version=IA().refreshKey;
   f.useEffect(()=>ee.subscribe((a,b)=>{
     if(a.isPlaying&&!b.isPlaying&&playing)playing.pause();
   }),[]);
   f.useEffect(()=>{
     let live=true,timer;
     const sync=()=>{clearTimeout(timer);timer=setTimeout(async()=>{
       try{const doc=await Xve(shell.projectId,file,'');if(live)publish(C.inspect(doc.content))}catch{}
     },180)};
     sync();window.addEventListener('hf-main-saved',sync);
     return ()=>{live=false;clearTimeout(timer);window.removeEventListener('hf-main-saved',sync)};
   },[shell.projectId,version]);
   f.useEffect(()=>{
     let menu,down;
     const press=e=>{
       down=null;
       if(e.button!==0||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey)return;
       const clip=e.target.closest?.('[data-hf-voice-clip]');
       if(!clip||e.target.closest('[data-badge],[role=slider],[data-trim-edge]'))return;
       down={id:clip.dataset.hfVoiceClip,x:e.clientX,y:e.clientY};
     };
     const selectClip=e=>{
       const hit=down;down=null;
       if(e.button!==0||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey)return;
       const clip=e.target.closest?.('[data-hf-voice-clip]');
       if(!clip||e.target.closest('[data-badge],[role=slider],[data-trim-edge]'))return;
       const id=clip.dataset.hfVoiceClip;
       if(e.detail&&(!hit||hit.id!==id||Math.hypot(hit.x-e.clientX,hit.y-e.clientY)>4))return;
       // Leave the timeline's native selection and playhead handling intact.
       queueMicrotask(()=>openEditor(id,'select'));
     };
     const close=()=>{menu?.remove();menu=null};
     const outside=e=>{if(!menu?.contains(e.target))close()};
     const key=e=>{if(e.key==='Escape')close()};
     function context(e){
       close();
       const clip=e.target.closest?.('[data-hf-voice-clip]'),row=e.target.closest?.('[data-timeline-row]')?.querySelector('[data-hf-voice-row]');
       if(e.shiftKey||(!clip&&!row))return;
       e.preventDefault();e.stopImmediatePropagation();
       menu=document.createElement('div');menu.className='hf-sub-menu hf-voice-menu';menu.setAttribute('role','menu');
       const add=(action,member)=>{
         const b=document.createElement('button');b.textContent=t(action);b.setAttribute('role','menuitem');b.dataset.voice=action;
         b.onclick=()=>{close();pending={member,action};gr.getState().activatePanel('voiceover');trigger?.()};
         menu.appendChild(b);
       };
       if(clip)add('edit',clip.dataset.hfVoiceClip);
       add('add',row?.dataset.hfVoiceRow||clip?.dataset.hfVoiceClip);
       document.body.append(menu);
       menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-menu.offsetWidth-6))+'px';
       menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-menu.offsetHeight-6))+'px';
       menu.firstChild.focus();
     }
     window.addEventListener('pointerdown',press,true);window.addEventListener('click',selectClip,true);
     window.addEventListener('contextmenu',context,true);window.addEventListener('pointerdown',outside,true);
     window.addEventListener('keydown',key,true);window.addEventListener('blur',close);
     return ()=>{close();pending=null;window.removeEventListener('pointerdown',press,true);window.removeEventListener('click',selectClip,true);window.removeEventListener('contextmenu',context,true);window.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',key,true);window.removeEventListener('blur',close)};
   },[shell.projectId]);
   return null;
 }
 const speakers=['Serena','Vivian','Uncle_Fu','Ryan','Aiden','Ono_Anna','Sohee','Eric','Dylan'];
 const languages=['Auto','Chinese','English','Japanese','Korean','German','Italian','Portuguese','Spanish','French','Russian'];
 const tones={normal:'',soft:'低声、轻柔耳语。冷静而略带神秘的成年女性在深夜贴近麦克风轻声说话。电影科幻感，低音区，语调克制平稳。',bright:'Speak in a lively, upbeat, energetic tone with a smile.',news:'Clear, composed professional news delivery. Precise articulation and deliberate pauses.',warm:'Speak with a soft, warm, reassuring and gentle tone.'};
 const defaults={text:'',mode:'builtin',speaker:'serena',language:'Auto',tone:'',design:'',speed:1,device:'auto',profile:'',transcript:'',consent:false};
 const speakerIds=speakers.map(s=>s.toLowerCase());
 const voiceName=(c,full=false)=>{
   if(c.mode!=='builtin')return t(c.mode);
   const i=speakerIds.indexOf(c.speaker);
   return i<0?c.speaker:speakers[i].replace('_',' ')+(full?' · '+t('speakers').split('|')[i]:'');
 };
 const speakerOptions=()=>speakerIds.map(speaker=><option key={speaker} value={speaker}>{voiceName({mode:'builtin',speaker},true)}</option>);
 function details(c){
   const tone=Object.keys(tones).find(k=>tones[k]===c.tone);
   return [t('languages').split('|')[languages.indexOf(c.language)],c.speed.toFixed(2)+'×',
     c.mode==='clone'?'':tone?t(tone):c.tone,c.device==='cpu'?'CPU':t('auto')+' GPU'].filter(Boolean).join(' · ');
 }
 function Review({rows,lanes,profiles,close,run}){
   const ref=f.useRef(null),[changes,change]=f.useState({});
   f.useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[]);
   return <dialog ref={ref} className="hf-v-review" data-voice="review" aria-label={t('review')} onCancel={close}>
     <header><strong>{t('review')} · {rows.length}</strong><p>{t('scope')}</p></header>
     <div className="hf-v-rows">{rows.map((row,i)=>{
       const c=row.config,voice=changes[row.id]??c.speaker;
       const profile=profiles.find(p=>p.id===c.profile);
       return <div key={row.id} data-voice-review={row.id}>
         <div className="hf-v-caption"><small>{t('track')} {lanes.indexOf(row.lane)+1} · {S.stamp(row.start)}</small>
           <strong>{c.text}</strong><small>{details(c)}</small>
           {c.mode==='design'&&<small>{c.design}</small>}
         </div>
         {c.mode==='builtin'?<select aria-label={t('builtin')+' '+(i+1)} data-voice="row-speaker" value={voice}
           data-modified={voice!==c.speaker} onChange={e=>change({...changes,[row.id]:e.target.value})}>{speakerOptions()}</select>:
           <span>{t(c.mode)}{profile?' · '+profile.name:''}</span>}
       </div>
     })}</div>
     <footer className="hfs-bar"><button data-voice="close-review" onClick={close}>{t('cancel')}</button>
       <button className="primary" data-voice="run-batch" onClick={()=>run(rows,changes)}>{t('runBatch')}</button></footer>
   </dialog>;
 }
 const now=()=>S.stamp(Math.max(0,Math.round(1000*ee.getState().currentTime)));
 function Panel({recordEdit,reload}){
   __hfLocale.useLanguage();
   const shell=Bo(),fm=SA(),visible=gr(s=>s.visiblePanels.has('voiceover')),version=IA().refreshKey,project=shell.projectId;
   const main=!shell.activeCompPath||shell.activeCompPath===file;
   const [v,set]=f.useState(defaults),[profiles,library]=f.useState([]),[name,title]=f.useState(''),[sample,choose]=f.useState(null);
   const [model,update]=f.useState({rows:[],lanes:[]}),[lane,track]=f.useState('new'),[start,time]=f.useState(now),[old,edit]=f.useState(null);
   const [busy,lock]=f.useState(false),[job,progress]=f.useState(null),[preview,show]=f.useState(null),[status,info]=f.useState('');
   const [split,splitLines]=f.useState(false),[failures,setFailures]=f.useState({}),[listen,listenTo]=f.useState('');
   const [review,reviewRows]=f.useState(null);
   const form=f.useRef(),parked=f.useRef(null),bankRef=f.useRef([]);
   form.current={v,name,sample,lane,start,split};
   const task=f.useRef(null),current=f.useRef(null),seq=f.useRef(0),init=f.useRef(true),box=f.useRef(),player=f.useRef(),changed=f.useRef(false);
   const request=(...args)=>api(project,...args);
   const error=e=>{if(e.voiceKey==='expired')release();info(t(e.voiceKey||'failed'));if(!e.voiceKey)console.error(e)};
   const release=()=>{
     if(!current.current)return;
     const {url,id}=current.current;
     URL.revokeObjectURL(url);request('cancel',{id}).catch(()=>{});show(null);current.current=null;
   };
   function patch(change){
     changed.current=true;release();info('');set(prev=>({...prev,...change}));
   }
   function setSample(s){
     if(s?.size>24*1024*1024||s?.size===0){info(t('badAudio'));return}
     choose(s);patch({profile:'',consent:false,transcript:''});
   }
   const read=async()=>C.inspect((await Xve(project,file,'')).content);
   const list=async()=>{
     const {list:voices}=await request('list');
     bankRef.current=voices;library(voices);
   };
   const restoreNew=()=>{
     const saved=parked.current;
     if(!saved)return false;
     parked.current=null;
     set(saved.v);title(saved.name);choose(saved.sample);track(saved.lane);time(saved.start);splitLines(saved.split);
     changed.current=true;
     return true;
   };
   const reset=(item,target,auto=false,append=false)=>{
     if(item&&!old&&changed.current&&!current.current)parked.current=form.current;
     release();edit(item);info('');listenTo('');changed.current=false;
     title('');
     if(item){
       const {generation,...config}=item.config;
       const profile=bankRef.current.find(p=>p.id===config.profile);
       set({...defaults,...config,consent:false,transcript:profile?.settings.transcript||''});choose(null);track(String(item.lane));
       time(S.stamp(item.start));if(!auto)ee.getState().requestSeek(item.start/1000);
     }else if(!restoreNew()){
       set(prev=>({...prev,text:'',consent:false}));track(String(target));
       time(append?S.stamp(Math.max(old.end,...model.rows.filter(r=>String(r.lane)===String(target)).map(r=>r.end))):now());
     }
     if(!auto)box.current?.focus();if(box.current)box.current.closest('.hf-voice').scrollTop=0;
   };
   const discard=()=>!(changed.current||current.current)||confirm(t('discard'));
   const loadItem=(item,auto=false)=>{
     if(item.id===old?.id&&(item.raw===old.raw||changed.current||current.current)){
       if(!auto)box.current?.focus();
       return;
     }
     if((!old&&!current.current)||discard())reset(item,null,auto);
     else info(t('keptInput'));
   };
   const refresh=async()=>{
     const id=++seq.current,state=await read();
     if(seq.current!==id)return;
     update(state);
     if(init.current){track(String(state.lanes[0]??'new'));init.current=false}
     else if(!old)track(prev=>prev==='new'||state.lanes.includes(+prev)?prev:String(state.lanes[0]??'new'));
     if(pending){
       const {member,action}=pending;
       const item=state.rows.find(q=>q.id===member);
       if(item?.config.profile&&!bankRef.current.some(p=>p.id===item.config.profile))await list();
       if(seq.current!==id||pending?.member!==member||pending?.action!==action)return;
       pending=null;
       if(!item)C.fail('changed');
       if(action!=='add')loadItem(item,action==='select');
       else if(discard())reset(null,item.lane);
     }
   };
   f.useEffect(()=>{
     if(!visible||!main)return;
     list().catch(error);
   },[visible,main,project]);
   f.useEffect(()=>{
     if(!visible||!main||busy||review)return;
     let timer;
     const sync=()=>{clearTimeout(timer);timer=setTimeout(()=>refresh().catch(error),140)};
     trigger=sync;refresh().catch(error);
     window.addEventListener('hf-main-saved',sync);window.addEventListener('focus',sync);
     const unsub=ee.subscribe((a,b)=>{if(a.elements!==b.elements)sync()});
     return ()=>{seq.current++;clearTimeout(timer);unsub();trigger=null;window.removeEventListener('hf-main-saved',sync);window.removeEventListener('focus',sync)};
   },[project,visible,main,version,busy,old,review]);
   function cancel(){
     const j=task.current;if(!j)return;j.stop=true;
     if(j.id)request('cancel',{id:j.id}).catch(()=>{});
   }
   f.useEffect(()=>()=>{cancel();release()},[]);
   const work=async fn=>{
      if(busy||task.current)return;
      lock(true);info('');
      try{await fn()}catch(e){error(e)}finally{lock(false);progress(null);task.current=null}
   };
   const changeProfile=id=>{
     const profile=profiles.find(x=>x.id===id);
     choose(null);title('');
     patch({...profile?.settings,profile:id,consent:false});
   };
   function check(needText){
     if(needText&&!/[\p{L}\p{N}]/u.test(v.text))C.fail('empty');
     if(v.mode==='clone'){
       if(!sample&&!profiles.some(p=>p.id===v.profile&&p.settings.mode==='clone'))C.fail('noProfile');
       if(!v.consent)C.fail('consent');
       if(sample?.size>24*1024*1024)C.fail('badAudio');
     }
     if(v.mode==='design'&&!v.design.trim())C.fail('describe');
   }
   const saveProfile=()=>work(async()=>{
     check(false);
     if(!name.trim())C.fail('name');
     const p=await request('save',{name,v:{...v,text:''}},v.mode==='clone'?sample:null);
     await list();set(prev=>({...prev,profile:p.id}));choose(null);title('');info(t('saved'));
   });
   const removeProfile=()=>work(async()=>{
     if(!confirm(t('removeVoice')))return;
     await request('remove',{id:v.profile});changeProfile('');await list();
   });
   async function write(remove,result){
     await shell.waitForPendingDomEditSaves();
     const config=remove?null:generatedSettings(v,result.device,result.duration);
     if(!remove&&v.mode==='clone'&&sample&&confirm(t('keepReference'))){
       const saved=await request('save',{name:(name.trim()||sample.name).slice(0,48),v:{...v,text:''}},sample);
       config.profile=saved.id;choose(null);title('');set(prev=>({...prev,profile:saved.id}));await list();
     }
     const plan={old,config,start:S.time(start),lane,remove,duration:result?.duration,src:result&&'assets/voice/qwen-'+result.id+'.wav'};
     const source=(await Xve(project,file,'')).content;
     const before=C.inspect(source);
     const resolved=!remove&&old?.draft&&plan.start===old.start&&Number(lane)===old.lane?
       C.resolve(source,new Map([[old.id,plan]])):null;
     let html;
     try{html=resolved?.html??C.update(source,plan)}
     catch(e){
       if(e.voiceKey!=='overlap'||!old||Number(lane)!==old.lane||plan.start!==old.start)throw e;
       const shift=C.ripple(source,plan);
       if(!confirm(t('ripple').replace('{n}',String(shift.count)))){info(t('overlap'));return}
       html=shift.html;
     }
     const end=C.inspect(html).duration;
     if(!remove){
       if(resolved?.moved&&!confirm(t('moveConflict')))return;
       if(end>before.duration&&!confirm(t('extend')+S.stamp(end)+'?'))return;
       const saved=await request('commit',{id:result.id});
       if(saved.src!==plan.src||saved.duration!==plan.duration)C.fail('changed');
     }
     const state=await persist(source,html,t(remove?'remove':old?'edit':'add'));
     if(old)staged.current.delete(old.id);
     const target=remove?old.lane:state.rows.find(x=>x.raw.includes(result.id)).lane;
     release();changed.current=false;edit(null);
     if(!restoreNew()){
       track(String(state.lanes.includes(target)?target:state.lanes[0]??'new'));
       set(prev=>({...prev,text:''}));time(remove?now():S.stamp(plan.start+plan.duration));
     }
     info(t(remove?'deleted':'done'));
   }
   function generate(insert){
     work(async()=>{
       if(!Number.isSafeInteger(S.time(start))&&insert)C.fail('badTime');
       if(insert&&current.current)return write(false,current.current);
       if(v.text.length>700)C.fail('long');
       check(true);release();
       const token=task.current={};progress({stage:'load',progress:0});
       try{
         token.id=(await request('start',{v},v.mode==='clone'?sample:null)).id;
         while(!token.stop){
           await new Promise(resolve=>setTimeout(resolve,550));
           if(token.stop)break;
           const state=await request('status',{id:token.id});
           if(token.stop)break;
           progress(state);
           if(!state.done)continue;
           const blob=await request('preview',{id:token.id});
           if(token.stop)break;
           const result={id:token.id,url:URL.createObjectURL(blob),duration:state.duration,device:state.device};
           current.current=result;show(result);progress(null);task.current=null;
           if(insert)await write(false,result);
           return;
         }
         cancel();info(t('stopped'));
       }catch(e){if(token.stop)info(t('stopped'));else{if(task.current)cancel();throw e}}
     });
   }

   const staged=f.useRef(new Map());
   const drafts=model.rows.filter(c=>c.draft);
   async function persist(source,html,label){
     const changes=await $u({projectId:project,label,readFile:fm.readProjectFile,writeFile:fm.writeProjectFile,recordEdit,
       files:{[file]:original=>{if(original!==source)C.fail('changed');return html}}});
     if(changes.length)reload();
     const state=C.inspect(html);update(state);publish(state);
     return state;
   }
   const addDraft=()=>work(async()=>{
     if(old&&!old.draft)C.fail('changed');
     check(true);
     const texts=(split&&!old?v.text.split(/\r?\n/):[v.text]).map(x=>x.trim()).filter(Boolean);
     if(texts.some(x=>!/[\p{L}\p{N}]/u.test(x)))C.fail('empty');
     if(texts.length>100||texts.some(x=>x.length>700))C.fail('long');
     const {transcript,consent,...config}=v;
     if(v.mode==='clone'&&sample){
       if(!confirm(t('saveSample')))return;
       const saved=await request('save',{name:(name.trim()||sample.name).slice(0,48),v:{...v,text:''}},sample);
       config.profile=saved.id;choose(null);title('');set(prev=>({...prev,profile:saved.id}));await list();
     }
     await shell.waitForPendingDomEditSaves();
     const source=(await Xve(project,file,'')).content;
     const result=C.queue(source,{old,start:S.time(start),lane,configs:texts.map(text=>({...config,text}))});
     if(result.end>C.inspect(source).duration&&!confirm(t('extend')+S.stamp(result.end)+'?'))return;
     await persist(source,result.html,t('queue'));
     if(old){staged.current.delete(old.id);setFailures(prev=>({...prev,[old.id]:''}))}
     release();changed.current=false;edit(null);
     if(!restoreNew()){set(prev=>({...prev,text:''}));track(String(result.lane));time(S.stamp(result.end))}
     info(t('queued')+' · '+texts.length);
   });
   const checkBatch=()=>work(async()=>{
     if(old&&(changed.current||S.time(start)!==old.start||String(old.lane)!==lane))C.fail('saveFirst');
     await shell.waitForPendingDomEditSaves();
     const state=await read();update(state);
     const rows=state.rows.filter(r=>r.draft);
     if(!rows.length)C.fail('changed');
     reviewRows(rows);
   });
   const batch=(reviewed,choices)=>work(async()=>{
     const cloning=reviewed.some(c=>c.config.mode==='clone');
     if(cloning&&!confirm(t('authorize')))return;
     reviewRows(null);
     const {list:bank}=await request('list');
     const initial=(await Xve(project,file,'')).content;
     const assigned=C.assignSpeakers(initial,reviewed,choices,speakerIds);
     const state=assigned===initial?C.inspect(initial):await persist(initial,assigned,t('review'));
     const batchRows=state.rows.filter(c=>c.draft);
     if(old?.draft){edit(null);changed.current=false;if(!restoreNew())set(prev=>({...prev,text:''}))}
     const token=task.current={};
     const results=new Map(),errors={};
     setFailures({});release();
     // Group by checkpoint and device, then place results in the original timeline order.
     const group=c=>c.config.mode+'/'+c.config.device;
     const pendingRows=[...batchRows].sort((a,b)=>group(a).localeCompare(group(b)));
     for(const [i,row] of pendingRows.entries()){
       if(token.stop)break;
       const cached=staged.current.get(row.id);
       if(cached&&cached.old.raw===row.raw){results.set(row.id,cached);continue}
       const push=state=>progress({...state,index:i+1,total:pendingRows.length,text:voiceName(row.config)+' · '+row.config.text});
       token.id=null;
       try{
         const v=C.batchConfig(row,bank,cloning);
         push({stage:'load',progress:0});
         token.id=(await request('start',{v})).id;
         if(token.stop){cancel();break}
         while(!token.stop){
           await new Promise(resolve=>setTimeout(resolve,350));
           if(token.stop)break;
           const state=await request('status',{id:token.id});
           if(token.stop)break;
           push(state);
           if(!state.done)continue;
           const saved=await request('commit',{id:token.id});
           const entry={old:row,config:generatedSettings(v,state.device,saved.duration),src:saved.src,duration:saved.duration};
           results.set(row.id,entry);staged.current.set(row.id,entry);
           break;
         }
       }catch(e){
         if(!token.stop)errors[row.id]=e.voiceKey||'failed';
         if(['busy','restart','memory','missing'].includes(e.voiceKey))break;
       }finally{
         if(token.id)await request('cancel',{id:token.id}).catch(()=>{});
         token.id=null;
       }
     }
     progress(null);setFailures(errors);
     if(results.size){
       await shell.waitForPendingDomEditSaves();
       const source=(await Xve(project,file,'')).content;
       const result=C.resolve(source,results);
       if(result.moved&&!confirm(t('moveConflict'))){info(t('retry'));return}
       if(result.end>C.inspect(source).duration&&!confirm(t('extend')+S.stamp(result.end)+'?')){info(t('retry'));return}
       const after=await persist(source,result.html,t('batch'));
       for(const id of results.keys())staged.current.delete(id);
       if(lane!=='new'&&!v.text)time(S.stamp(Math.max(0,...after.rows.filter(c=>c.lane===Number(lane)).map(c=>c.end))));
     }
     const reason=Object.values(errors)[0];
     info((token.stop?t('stopped'):t('batchDone'))+' '+results.size+'/'+batchRows.length+(reason?' · '+t(reason):''));
   });
   const tone=Object.keys(tones).find(k=>tones[k]===v.tone)||'manual';
   const last=Math.max(0,...model.rows.filter(q=>String(q.lane)===lane&&q.id!==old?.id).map(q=>q.end));
   const profile=profiles.find(p=>p.id===v.profile);
   const configFields=(name,attrs={})=>({value:v[name],onChange:e=>patch({[name]:e.target.value}),...attrs});
   const label=k=>t(k);
   const chooseMode=mode=>{choose(null);patch({mode,profile:'',transcript:'',consent:false})};
   const devices=<select data-voice="device" aria-label={t('device')} title={t('device')} {...configFields('device')}><option value="auto">{t('auto')} · GPU</option><option value="cpu">CPU</option></select>;
   const changeTime=value=>{if(old)changed.current=true;time(value)};
   return <section className="hf-subs hf-voice" data-voice="panel">
     {review&&<Review rows={review} lanes={model.lanes} profiles={profiles} close={()=>reviewRows(null)} run={batch}/>}
     {!!drafts.length&&!job&&<div className="hfs-bar hf-v-batch">
       <span>{t('draft')} · {drafts.length}</span>
       <button className="primary" title={t('onlyDraft')} data-voice="batch" disabled={busy||!main} onClick={checkBatch}>{t('batch')}</button>
     </div>}
     {job&&<div className="hf-v-job" role="status">
       {job.total&&<div>{job.index} / {job.total}　{job.text}</div>}
       <div className="hfs-bar"><span>{t(job.stage)} {job.part?job.part+'/'+job.count:''} {job.device?.toUpperCase()}</span>
         <progress max="100" value={job.progress}/><button data-voice="stop" onClick={cancel}>{t('cancel')}</button>
       </div></div>}
     <fieldset disabled={!main||busy}>
       <div className="hfs-bar">
         <select data-voice="lane" aria-label={t('track')} value={lane} onChange={e=>{if(old)changed.current=true;track(e.target.value)}}>
           {model.lanes.map((l,i)=><option key={l} value={String(l)}>{t('track')} {i+1}</option>)}
           <option value="new">＋ {t('new')}</option>
         </select>
         <select data-voice="language" {...configFields('language')}>{languages.map((l,i)=><option key={l} value={l}>{t('languages').split('|')[i]}</option>)}</select>
         {old&&<button data-voice="back" onClick={()=>discard()&&reset(null,old.lane,false,true)}>{t(parked.current?'resumeInput':'newLine')}</button>}
       </div>
       <div className="hfs-bar hf-v-time">
         <label>{t('start')}</label>
         <input data-voice="time" aria-label={t('start')} value={start} onFocus={e=>e.target.select()} onChange={e=>changeTime(e.target.value)}/>
         <button data-voice="head" title={t('playhead')} aria-label={t('playhead')} onClick={()=>changeTime(now())}>⌖</button>
         <button data-voice="append" onClick={()=>changeTime(S.stamp(last))}>{t('end')}</button>
       </div>
       <div className="hf-v-copy">
         <textarea data-voice="text" ref={box} rows="2" maxLength={split&&!old?12000:700} placeholder={t('text')} {...configFields('text')}/>
         <small>{v.text.length}/{split&&!old?12000:700}</small>
       </div>
       {(!old||old.draft)&&<div className="hfs-bar hf-v-queue">
         {!old&&<label><input type="checkbox" data-voice="split" checked={split} onChange={e=>splitLines(e.target.checked)}/> {t('split')}</label>}
         <button data-voice="queue" title={t('onlyDraft')} onClick={addDraft}>{old?t('updateDraft'):'＋ '+t('queue')}</button>
       </div>}
       <small className="hf-v-scope" data-voice="scope">{old?t('editing')+' · '+S.stamp(old.start)+' · '+(old.duration/1000).toFixed(2)+' s':t('newOnly')}</small>
       <div className="hf-v-modes">
         {['builtin','design','clone'].map(m=><button key={m} data-voice={m} aria-pressed={v.mode===m} onClick={()=>chooseMode(m)}>{t(m)}</button>)}
       </div>
       {v.mode==='clone'&&<Reference sample={sample} profile={profile} select={setSample}/>}
       <div className="hfs-bar">
         {v.mode==='builtin'&&<select aria-label={t('builtin')} data-voice="speaker" value={v.speaker} onChange={e=>patch({speaker:e.target.value,profile:''})}>
           {speakerOptions()}
         </select>}
         <select aria-label={t('library')} data-voice="library" value={profile?.id||''} onChange={e=>changeProfile(e.target.value)}>
           <option value="">{t('library')}</option>
           {profiles.map(p=><option key={p.id} value={p.id}>{p.name} · {t(p.settings.mode)}</option>)}
         </select>
       </div>
       {v.mode==='design'&&<textarea data-voice="description" rows="2" maxLength="400" placeholder={t('describe')} {...configFields('design')}/>}
       {v.mode==='clone'?<>
         {old?.config.mode==='clone'&&!sample&&!profile&&<small className="danger" data-voice="missing-ref">{t('missingRef')}</small>}
         <textarea data-voice="transcript" rows="2" maxLength="400" readOnly={!!profile} placeholder={profile?t('noTranscript'):t('transcript')} {...configFields('transcript')}/>
         <small>{t('imitate')}</small>
         <label><input type="checkbox" data-voice="consent" checked={v.consent} onChange={e=>patch({consent:e.target.checked})}/> {t('consent')}</label>
       </>:<>
         <div className="hfs-bar">
           <select data-voice="tone" aria-label={t('manual')} value={tone} onChange={e=>patch({tone:tones[e.target.value]})}>
             {Object.keys(tones).map(k=><option key={k} value={k}>{label(k)}</option>)}
             <option disabled value="manual">{t('manual')}</option>
           </select>
           <label>{t('speed')}</label>
           <input data-voice="speed" type="range" min=".65" max="1.6" step=".05" aria-label={t('speed')} value={v.speed} onChange={e=>patch({speed:+e.target.value})}/>
           <output>{v.speed.toFixed(2)}×</output>
         </div>
         <textarea rows={v.tone?2:1} data-voice="instruction" maxLength="400" placeholder={t('tone')} {...configFields('tone')}/>
       </>}
       {v.mode==='clone'&&<div className="hfs-bar"><label>{t('speed')}</label><input data-voice="speed" aria-label={t('speed')} type="range" min=".65" max="1.6" step=".05" value={v.speed} onChange={e=>patch({speed:+e.target.value})}/><output>{v.speed.toFixed(2)}×</output></div>}
       <details className="hf-v-prefs">
         <summary>{t('save')} · {t('device')}</summary>
         <div className="hfs-bar">
           <input data-voice="name" maxLength="48" value={name} placeholder={t('name')} onChange={e=>title(e.target.value)}/>
           <button data-voice="save" onClick={saveProfile}>{t('save')}</button>
           {profile&&<button className="danger" data-voice="forget" onClick={removeProfile}>{t('remove')}</button>}
         </div>
         <div className="hfs-bar">Qwen3-TTS · 1.7B {devices}</div>
       </details>
     </fieldset>
     <div className="hf-v-controls">
       {preview&&<audio key={preview.url} ref={player} src={preview.url} controls onPlay={solo} autoPlay={!busy} data-voice="audio"/>}
       {!job&&<div className="hfs-bar">
         <button disabled={busy||!main} data-voice="preview" onClick={()=>generate(false)}>▷ {t('preview')}</button>
         <button className="primary" disabled={busy||!main} data-voice="insert" onClick={()=>generate(true)}>{t(old?(preview?'use':old.draft?'one':'replace'):(preview?'apply':'insert'))}</button>
         {old&&<button disabled={busy||!main} className="danger" aria-label={t('remove')} title={t('remove')} data-voice="remove" onClick={()=>confirm(t('deleteClip'))&&work(()=>write(true))}>×</button>}
       </div>}
       {(!main||status)&&<div role="status" className={[t('done'),t('saved'),t('deleted'),t('stopped'),t('queued'),t('batchDone')].some(s=>status.startsWith(s))?'':'danger'}>{main?status:t('main')}</div>}
     </div>
     {!!model.rows.length&&<div className="hf-v-list">
       <small>{t('tip')}</small>
       {model.rows.map(c=><div key={c.id} data-voice-item={c.id}>
         <div className="hfs-cue">
           <button className="hfs-seek" onClick={()=>ee.getState().requestSeek(c.start/1000)}>{S.stamp(c.start).replace(/^00:/,'')}</button>
           <button disabled={busy} className="hfs-line" aria-pressed={old?.id===c.id} title={c.config.text+' · '+details(c.config)} onClick={()=>loadItem(c)}>{model.lanes.indexOf(c.lane)+1} · {voiceName(c.config)} · {c.config.text}</button>
           {c.draft?<button disabled={busy} data-voice="open-one" onClick={()=>loadItem(c)}>{t('draft')}</button>:
             C.valid(c.src)&&<button data-voice="listen" title={t('replay')} onClick={()=>listenTo(listen===c.id?'':c.id)}>▷</button>}
         </div>
         {c.draft&&failures[c.id]&&<small className="danger">{t(failures[c.id])}</small>}
         {listen===c.id&&C.valid(c.src)&&<Player key={c.src} kind="list-audio" src={playback(project,c.src)}/>}
       </div>)}
     </div>}
   </section>
 }
 return {Icon,Panel,Bridge,Design,restore,clipId,isTrack,useTitle};
})();
