'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawn}=require('node:child_process'),readline=require('node:readline');
const root=path.resolve(__dirname,'../..'),local=(...a)=>path.join(root,...a);
const runtime=local('runtime/tts'),python=path.join(runtime,'python.exe'),ff=local('runtime/ffmpeg/ffmpeg.exe');
const bank=local('data','voices','qwen'),tmp=local('data','temp');
const uid=()=>crypto.randomUUID(),safe=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const fail=key=>{throw Object.assign(Error(key),{key})};
const voices=['serena','vivian','uncle_fu','ryan','aiden','ono_anna','sohee','eric','dylan'];
const languages=['Auto','Chinese','English','Japanese','Korean','German','Italian','Portuguese','Spanish','French','Russian'];
function validate(v,generate=true){
  if(!v||!['builtin','design','clone'].includes(v.mode)||!voices.includes(v.speaker)||!languages.includes(v.language)||
    !Number.isFinite(v.speed)||v.speed<.65||v.speed>1.6||!['auto','cpu'].includes(v.device))fail('invalid');
  for(const k of ['tone','design','transcript','text']){
    if(typeof v[k]!=='string'||v[k].length>(k==='text'?700:400)||v[k].includes('\0'))fail('invalid');
  }
  if(generate&&!/[\p{L}\p{N}]/u.test(v.text))fail('empty');
  if(v.mode==='design'&&!v.design.trim())fail('describe');
  if(v.mode==='clone'&&!(v.consent===true))fail('consent');
  return Object.fromEntries(['mode','speaker','language','speed','tone','design','transcript','text','device'].map(k=>[k,v[k]]));
}
function inside(base,name){
  const dir=path.join(base,name);
  fs.mkdirSync(dir,{recursive:true});
  if(fs.realpathSync(dir)!==path.join(fs.realpathSync(base),name))fail('invalid');
  return dir;
}
function environment(){
  const system=process.env.SystemRoot||'C:\\Windows';
  const env={...process.env};
  for(const k of Object.keys(env))if(/^(PYTHON|VIRTUAL_ENV|CONDA|HF_|TRANSFORMERS_|CUDA_PATH|TORCH_|NUMBA_|PATH$)/i.test(k))delete env[k];
  return Object.assign(env,{PATH:[runtime,path.join(runtime,'packages/torch/lib'),path.dirname(ff),path.join(system,'System32'),system].join(';'),
    HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1',HF_HOME:local('data/tts-cache/hub'),
    TORCH_HOME:local('data/tts-cache/torch'),NUMBA_CACHE_DIR:local('data/tts-cache/numba'),CUDA_CACHE_PATH:local('data/tts-cache/cuda'),
    TOKENIZERS_PARALLELISM:'false',TEMP:tmp,TMP:tmp,USERPROFILE:local('data/home'),HOME:local('data/home')});
}
// Keep one model warm for repeated edits. EOF on the private pipe ends the worker.
function pool(){
  let handle;
  const retire=h=>{
    if(!h)return;
    if(handle===h)handle=null;
    clearTimeout(h.timer);
    if(h.proc.exitCode===null&&!h.proc.killed)h.proc.kill();
  };
  function start(key){
    const proc=spawn(python,['-I','-B','-X','utf8',path.join(__dirname,'worker.py')],
      {env:environment(),windowsHide:true,cwd:root,stdio:['pipe','pipe','pipe']});
    const h={proc,key,err:'',active:null};
    proc.stderr.on('data',b=>h.err=(h.err+b).slice(-2200));
    const finish=reason=>{
      const call=h.active;h.active=null;
      if(!call){retire(h);return}
      const {j,resolve,reject}=call;
      j.proc=null;clearTimeout(h.timer);
      const error=j.stop?'stopped':j.state.error||reason;
      if(error){
        if(!j.stop)console.warn('[tts]',error,h.err);
        retire(h);reject(Object.assign(Error(error),{key:error}));
      }else{
        h.timer=setTimeout(()=>retire(h),90000);h.timer.unref();
        resolve();
      }
    };
    proc.on('error',()=>finish('failed'));proc.once('close',()=>finish('failed'));
    proc.stdin.on('error',()=>finish('failed'));
    readline.createInterface({input:proc.stdout}).on('line',line=>{
      if(!h.active)return;
      let m;try{m=JSON.parse(line)}catch{return}
      for(const k of ['stage','progress','part','count','device','error','samples'])if(k in m)h.active.j.state[k]=m[k];
      if(m.finished)finish();
    });
    return h;
  }
  return (j,data)=>new Promise((resolve,reject)=>{
    if(j.stop)fail('stopped');
    if(handle?.active)fail('busy');
    const key=data.mode+'-'+data.device;
    if(handle?.key!==key||handle.proc.killed){retire(handle);handle=start(key)}
    const h=handle;clearTimeout(h.timer);h.active={j,resolve,reject};j.proc=h.proc;
    h.timer=setTimeout(()=>retire(h),30*60*1000);h.timer.unref();
    h.proc.stdin.write(JSON.stringify(data)+'\n');
  });
}
function run(j,exe,args,data){
  if(j.stop)fail('stopped');
  return new Promise((resolve,reject)=>{
    const proc=j.proc=spawn(exe,args,{env:environment(),windowsHide:true,cwd:root,stdio:['pipe','pipe','pipe']});
    let err='';
    proc.stderr.on('data',b=>err=(err+b).slice(-2200));
    proc.stdin.on('error',()=>{});proc.stdin.end(data?JSON.stringify(data):'');
    proc.on('error',reject);
    readline.createInterface({input:proc.stdout}).on('line',line=>{
      try{const msg=JSON.parse(line);for(const key of ['stage','progress','part','count','device','error','samples'])if(key in msg)j.state[key]=msg[key]}catch{}
    });
    proc.on('close',code=>{
      j.proc=null;
      if(!j.stop&&(code||j.state.error))console.warn('[tts]',String(code),err);
      if(code||j.stop||j.state.error)reject(Object.assign(Error('tts'),{key:j.stop?'stopped':j.state.error||(exe===ff?'badAudio':'failed')}));
      else resolve();
    });
  });
}
function wavDuration(file){
  const buf=fs.readFileSync(file);
  if(buf.toString('ascii',0,4)!=='RIFF')fail('badAudio');
  let bps=0;
  for(let p=12;p+8<=buf.length;){
    const key=buf.toString('ascii',p,p+4),size=buf.readUInt32LE(p+4);
    if(key==='fmt ')bps=buf.readUInt32LE(p+16);
    if(key==='data'&&bps&&size&&p+8+size<=buf.length)return Math.ceil(1000*size/bps);
    p+=8+size+(size%2);
  }
  fail('badAudio');
}
function load(id){
  if(!safe(id))fail('noProfile');
  try{return JSON.parse(fs.readFileSync(path.join(bank,id+'.json'),'utf8'))}catch{fail('noProfile')}
}
async function reference(j,v,file){
  const sample=path.join(j.dir,'reference.wav');
  if(file&&file.size){
    if(file.size>24*1024*1024)fail('badAudio');
    const input=path.join(j.dir,'input');
    fs.writeFileSync(input,Buffer.from(await file.arrayBuffer()));
    await run(j,ff,['-nostdin','-v','error','-protocol_whitelist','file,pipe','-format_whitelist','wav,flac,mp3,ogg,mov,aac,matroska,webm','-i',input,'-map','0:a:0','-vn','-sn','-t','31','-ar','24000','-ac','1','-c:a','pcm_s16le',sample]);
    const ms=wavDuration(sample);
    if(ms<2000||ms>30000)fail('badAudio');
    const a=fs.readFileSync(sample);let power=0;
    for(let p=a.length-2*Math.floor(ms*24)+64;p<a.length-1;p+=2)power+=a.readInt16LE(p)**2;
    if(power/(ms*24)<2500)fail('badAudio');
  }else{
    if(load(v.profile).settings.mode!=='clone')fail('noProfile');
    fs.copyFileSync(path.join(bank,v.profile+'.wav'),sample);
  }
  return sample;
}
async function synth(j,v,file,infer){
  const args=validate(v),output=path.join(j.dir,'raw.wav');
  if(args.mode==='clone')args.sample=await reference(j,v,file);
  if(infer)await infer(j,{...args,output});
  else await run(j,python,['-I','-B','-X','utf8',path.join(__dirname,'worker.py')],{...args,output});
  if(!j.state.samples)fail('failed');
  j.wav=path.join(j.dir,'voice.wav');
  await run(j,ff,['-nostdin','-v','error','-i',output,'-af','atempo='+v.speed+',aresample=48000','-ac','1','-c:a','pcm_s16le',j.wav]);
  for(const f of ['input','reference.wav','raw.wav'])fs.rmSync(path.join(j.dir,f),{force:true});
  j.state.duration=wavDuration(j.wav);
  j.state.progress=100;
}
function clear(j){
  if(!j?.dir)return;
  for(const file of ['input','reference.wav','raw.wav','voice.wav']){
    try{fs.unlinkSync(path.join(j.dir,file))}catch{}
  }
  try{fs.rmdirSync(j.dir)}catch{}
}
function mount(app,dir,id){
  let active;
  const infer=pool();
  const completed=new Map();
  const newJob=()=>({id:uid(),dir:fs.mkdtempSync(path.join(tmp,'hf-tts-')),state:{stage:'load',progress:1}});
  app.post('/api/hf-tts/:action',async c=>{
    const host=c.req.header('host'),type=c.req.header('content-type')||'',size=Number(c.req.header('content-length'));
    if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host)||c.req.header('origin')!=='http://'+host||
       c.req.header('sec-fetch-site')!=='same-origin'||c.req.header('x-hf-tts')!=='studio'||!(size>0&&size<25*1024*1024)||
       !type.startsWith('multipart/form-data;'))return c.json({error:'denied'},403);
    try{
      const action=c.req.param('action'),form=await c.req.formData(),body=JSON.parse(form.get('data')),file=form.get('sample');
      if(body.project!==id)fail('invalid');
      fs.mkdirSync(bank,{recursive:true});fs.mkdirSync(tmp,{recursive:true});
      if(action==='list'){
        const list=[];
        for(const name of fs.readdirSync(bank))if(name.endsWith('.json')){try{list.push(load(name.slice(0,-5)))}catch{}}
        return c.json({list:list.sort((a,b)=>a.name.localeCompare(b.name))});
      }
      if(action==='remove'){
        const profile=load(body.id);
        fs.unlinkSync(path.join(bank,body.id+'.json'));
        if(profile.settings.mode==='clone')fs.rmSync(path.join(bank,body.id+'.wav'),{force:true});
        return c.json({ok:true});
      }
      if(action==='save'){
        const settings=validate(body.v,false);
        if(typeof body.name!=='string'||!body.name.trim()||body.name.length>48)fail('name');
        delete settings.text;
        const profile={id:uid(),name:body.name.trim(),settings};
        const task=newJob();
        try{
          if(settings.mode==='clone'){
            const ref=await reference(task,body.v,file);
            fs.copyFileSync(ref,path.join(bank,profile.id+'.wav'),fs.constants.COPYFILE_EXCL);
          }
          fs.writeFileSync(path.join(bank,profile.id+'.json'),JSON.stringify(profile),{flag:'wx'});
          return c.json(profile);
        }finally{clear(task)}
      }
      if(action==='start'){
        if(active)fail('busy');
        validate(body.v);
        const j=active=newJob();
        synth(j,body.v,file,infer).catch(e=>{if(!e.key)console.warn('[tts]',e.message);j.state.error=e.key||'failed'}).finally(()=>{
          j.state.done=true;active=null;
          if(j.state.error)clear(j);
          completed.set(j.id,j);
          setTimeout(()=>{completed.delete(j.id);clear(j)},1800000).unref();
        });
        return c.json({id:j.id});
      }
      const j=active&&active.id===body.id?active:completed.get(body.id);
      if(!j)fail('expired');
      if(action==='cancel'){
        if(!j.state.done){j.stop=true;j.proc?.kill()}else{completed.delete(j.id);clear(j)}
        return c.json({ok:true});
      }
      if(action==='status')return c.json(j.state);
      if(!j.state.done||j.state.error)fail('expired');
      if(action==='preview')return c.body(fs.readFileSync(j.wav),200,{'Content-Type':'audio/wav','Cache-Control':'no-store'});
      if(action==='commit'){
        const folder=inside(inside(fs.realpathSync(dir),'assets'),'voice');
        const name='qwen-'+j.id+'.wav';
        if(!j.committed){fs.copyFileSync(j.wav,path.join(folder,name),fs.constants.COPYFILE_EXCL);j.committed=true}
        return c.json({src:'assets/voice/'+name,duration:j.state.duration});
      }
      fail('invalid');
    }catch(e){if(!e.key)console.warn('[tts]',e.message);return c.json({error:e.key||'failed'},400)}
  });
}
module.exports={mount,synth,clear,environment};
