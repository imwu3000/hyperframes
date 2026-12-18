'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawn}=require('node:child_process'),readline=require('node:readline');
const root=path.resolve(__dirname,'../..'),asr=path.join(root,'runtime/asr');
const html=new Function(fs.readFileSync(path.join(__dirname,'../subtitles/parse5.js'),'utf8')+'\nreturn __hfHtml')();
const attr=(n,k)=>n.attrs?.find(a=>a.name===k)?.value;
const fail=key=>{throw Object.assign(Error(key),{key})};
function timeline(dir){
  const base=fs.realpathSync(dir);
  function local(file){
    const candidate=fs.realpathSync(file),rel=path.relative(base,candidate);
    if(path.isAbsolute(rel)||rel.startsWith('..')||!fs.statSync(candidate).isFile())fail('badMedia');
    return candidate;
  }
  const src=fs.readFileSync(local(path.join(base,'index.html')),'utf8');
  const groups=new Map();
  function visit(n,parent=0){
    const start=parent+Number(attr(n,'data-start')??0);
    const tag=n.tagName;
    if(['audio','video'].includes(tag)){
      const source=attr(n,'src')||attr(n.childNodes.find(a=>a.tagName==='source')||{},'src');
      if(!source)return;
      const lane=Number(attr(n,'data-track-index')||0),key=tag+'-'+lane;
      if(!Number.isInteger(lane))return;
      const group=groups.get(key)||{key,tag,lane,clips:[]};
      const trim=Number(attr(n,'data-media-start')??attr(n,'data-playback-start')??0);
      const duration=Number(attr(n,'data-duration')||0);
      const rate=Number(attr(n,'data-playback-rate')??1);
      group.clips.push({source,start,trim,duration,rate,muted:attr(n,'muted')!==undefined||attr(n,'data-volume')==='0'});
      groups.set(key,group);
    }
    n.childNodes?.forEach(c=>visit(c,start));
  }
  visit(html.parse(src));
  const list=[...groups.values()].sort((a,b)=>Number(a.clips.every(c=>c.muted))-Number(b.clips.every(c=>c.muted))||a.tag.localeCompare(b.tag)||a.lane-b.lane);
  const hash=crypto.createHash('sha256').update(JSON.stringify(list)).digest('hex');
  const options=list.map(g=>({key:g.key,tag:g.tag,lane:g.lane,count:g.clips.length,
    title:decodeURIComponent(g.clips[0].source.split('/').at(-1).split('?')[0]),muted:g.clips.every(c=>c.muted)}));
  function plan(key){
    const group=groups.get(key);
    if(!group)fail('badMedia');
    return group.clips.map(c=>{
      const decoded=decodeURIComponent(c.source.split(/[?#]/)[0]);
      if(/[:\\\0]/.test(decoded)||path.isAbsolute(decoded)||decoded.split('/').includes('..')||
         !/\.(mp4|m4a|mov|mkv|wav|mp3|flac|aac|ogg|opus|webm|avi|mpeg|mpg|m4v|wma|aif|aiff)$/i.test(decoded))fail('badMedia');
      if(![c.start,c.duration,c.rate,c.trim].every(Number.isFinite)||c.start<0||c.start>360000||c.duration<0||c.trim<0||c.rate<0.0625||c.rate>16)fail('badMedia');
      return {...c,file:local(path.join(base,decoded))};
    });
  }
  return {hash,options,plan};
}
function child(job,exe,args,env,input,receive){
  if(job.cancelled)fail('cancelled');
  return new Promise((resolve,reject)=>{
    const proc=spawn(exe,args,{env,cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe']});
    job.proc=proc;
    let err='';
    proc.stderr.on('data',b=>err=(err+b.toString()).slice(-550));
    proc.on('error',reject);
    proc.stdin.on('error',()=>{});
    proc.stdin.end(input||'');
    if(receive)readline.createInterface({input:proc.stdout}).on('line',s=>{
      try{const m=JSON.parse(s);receive(m)}catch{}
    });else proc.stdout.resume();
    proc.on('close',code=>{
      job.proc=null;
      if(job.cancelled)return reject(Object.assign(Error('cancelled'),{key:'cancelled'}));
      if(code)return reject(Error(err||String(code)));
      resolve();
    });
  });
}
async function run(job,clips,lang,device){
  const temp=path.join(root,'data/temp');fs.mkdirSync(temp,{recursive:true});
  const folder=fs.mkdtempSync(path.join(temp,'speech-')),files=[];
  const env={...process.env,PATH:path.join(asr,'cuda')+';'+asr+';'+path.join(process.env.SystemRoot,'System32')+';'+process.env.SystemRoot,
    HF_HUB_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1',HF_HOME:path.join(root,'data/models'),TOKENIZERS_PARALLELISM:'false',TEMP:temp,TMP:temp};
  try{
    for(const [i,c] of clips.entries()){
      const file=path.join(folder,i+'.pcm');
      files.push({file,start:Math.round(16000*c.start)});
      let speed=c.rate,filters=[];
      while(speed<.5){filters.push('atempo=0.5');speed*=2}
      while(speed>2){filters.push('atempo=2');speed/=2}
      if(speed!==1)filters.push('atempo='+speed);
      const argv=['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','file,pipe',
        '-format_whitelist','mov,matroska,webm,wav,mp3,flac,aac,ogg,avi,mpeg,asf,aiff','-ss',String(c.trim),'-i',c.file,
        '-map','0:a:0','-vn','-sn','-dn',...(filters.length?['-af',filters.join(',')]:[]),
        ...(c.duration?['-t',String(c.duration)]:[]),'-ac','1','-ar','16000','-f','f32le',file];
      try{await child(job,path.join(root,'runtime/ffmpeg/ffmpeg.exe'),argv,env)}
      catch(e){if(!job.cancelled)console.warn('[speech] decode:',e.message);fail(job.cancelled?'cancelled':'decodeError')}
      job.progress=Math.round(15*(i+1)/clips.length);
    }
    for(const engine of (device==='cpu'?['cpu']:['cuda','cpu'])){
      job.engine=engine;
      try{
        await child(job,path.join(asr,'python.exe'),['-I','-B','-X','utf8',path.join(__dirname,'worker.py')],env,
          JSON.stringify({clips:files,lang,device:engine}),m=>{
            if(m.cues)job.cues=m.cues;
            if(m.error)job.error=m.error;
            if(m.language)job.language=m.language;
            if(m.progress)job.progress=m.progress;
          });
        if(!job.cues&&!job.error)throw Error('No result');
        break;
      }catch(e){
        if(job.cancelled)fail('cancelled');
        console.warn('[speech]',engine,e.message);
        if(engine==='cpu')fail('asrError');
      }
    }
  }finally{
    for(const {file} of files)try{fs.unlinkSync(file)}catch{}
    try{fs.rmdirSync(folder)}catch{}
  }
}
function mount(app,dir,id){
  require('../tts/routes.cjs').mount(app,dir,id);
  let job;
  app.post('/api/hf-speech/:action',async c=>{
    const host=c.req.header('host'),origin=c.req.header('origin');
    if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host)||origin!=='http://'+host||
       c.req.header('sec-fetch-site')!=='same-origin'||c.req.header('x-hf-speech')!=='studio'||
       c.req.header('content-type')!=='application/json'||!(Number(c.req.header('content-length'))<=2048))
      return c.json({error:'denied'},403);
    try{
      const body=await c.req.json(),action=c.req.param('action');
      if(body.project!==id)fail('badMedia');
      if(action==='list'){
        const {options,hash}=timeline(dir);return c.json({options,hash});
      }
      if(action==='start'){
        if(job&&!job.done)fail('asrBusy');
        const plan=timeline(dir);
        if(plan.hash!==body.hash)fail('changedAudio');
        if(!['','zh','en','ja','ko'].includes(body.lang))fail('badMedia');
        const clips=plan.plan(body.source);
        const active=job={id:crypto.randomUUID(),hash:plan.hash,progress:0};
        run(active,clips,body.lang,body.device).catch(e=>{active.error=e.key||'asrError'}).finally(()=>{
          active.done=true;
          setTimeout(()=>{if(job===active)job=null},900000).unref();
        });
        return c.json({id:active.id});
      }
      if(!job||body.id!==job.id)fail('asrError');
      if(action==='cancel'){
        job.cancelled=true;job.proc?.kill();
        return c.json({ok:true});
      }
      if(action!=='status')fail('asrError');
      if(job.done&&job.cues&&timeline(dir).hash!==job.hash)fail('changedAudio');
      return c.json({done:!!job.done,progress:job.progress,engine:job.engine,language:job.language,
        ...(job.done?{error:job.error,cues:job.cues}:{})});
    }catch(e){return c.json({error:e.key||'badMedia'},400)}
  });
}
module.exports={mount,timeline,run};
