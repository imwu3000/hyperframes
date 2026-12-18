"""A single offline job, released on completion, cancellation or launcher shutdown."""
import sys, os, json, re, traceback, random
from pathlib import Path

def emit(**fields):
    print(json.dumps(fields,ensure_ascii=True),flush=True)

def phrases(text):
    # Keep short lines together, prefer punctuation over breaks inside words.
    for line in text.splitlines():
        line=line.strip()
        while line:
            limit=95 if re.search(r'[\u3000-\ud7ff]',line) else 230
            cut=len(line)
            if cut>limit:
                end=[m.end() for m in re.finditer(r'[。！？；.!?;]\s*',line[:limit])]
                soft=[m.end() for m in re.finditer(r'[，、,：:\s]',line[:limit])]
                cut=(end or soft or [limit])[-1]
            part,line=line[:cut].strip(),line[cut:].strip()
            if any(ch.isalnum() for ch in part):
                yield part

cached=None
def main(job):
    global cached
    root=Path(sys.executable).parent
    emit(stage='load',progress=5)
    import torch, numpy as np, soundfile as sf
    from qwen_tts import Qwen3TTSModel
    assert all(not p or Path(p).resolve().is_relative_to(root) for p in sys.path),sys.path
    mode=job['mode']
    kind={'builtin':'CustomVoice','design':'VoiceDesign','clone':'Base'}[mode]
    directory=root/'models'/('Qwen3-TTS-12Hz-1.7B-'+kind)
    if not (directory/'model.safetensors').is_file():
        return emit(error='missing')
    gpu=torch.cuda.is_available() and job.get('device')!='cpu'
    device='cuda:0' if gpu else 'cpu'
    torch.set_num_threads(min(8,os.cpu_count() or 4))
    seed=job.get('seed',192)
    torch.manual_seed(seed);random.seed(seed);np.random.seed(seed)
    emit(stage='load',progress=12,device=device)
    if cached is None:
        model=Qwen3TTSModel.from_pretrained(str(directory),device_map=device,
            dtype=torch.bfloat16 if gpu and torch.cuda.is_bf16_supported() else torch.float16 if gpu else torch.float32,
            attn_implementation='sdpa',local_files_only=True)
        cached=(kind,device,model)
    else:
        assert cached[:2]==(kind,device)
        model=cached[2]
    params=dict(language=job['language'])
    if mode=='clone':
        ref,sr=sf.read(job['sample'],dtype='float32')
        transcript=job.get('transcript','').strip()
        params['voice_clone_prompt']=model.create_voice_clone_prompt(ref_audio=(ref,sr),
            ref_text=transcript or None,x_vector_only_mode=not bool(transcript))
        generate=model.generate_voice_clone
    elif mode=='design':
        params['instruct']=job['design']+'\n'+job['tone']
        generate=model.generate_voice_design
    else:
        params.update(speaker=job['speaker'],instruct=job['tone'] or None)
        generate=model.generate_custom_voice
    chunks=list(phrases(job['text']))
    if not chunks:return emit(error='empty')
    if len(chunks)>24:return emit(error='long')
    parts=[]
    for i,part in enumerate(chunks):
        emit(stage='synth',progress=24+int(68*i/len(chunks)),part=i+1,count=len(chunks))
        cap=min(1000,max(176,len(part)*8+96))
        wavs,sr=generate(text=part,max_new_tokens=cap,**params)
        a=np.asarray(wavs[0],dtype=np.float32).reshape(-1)
        if len(a)/sr >= (cap-2)/12.5:return emit(error='long')
        if not np.all(np.isfinite(a)) or not len(a):return emit(error='silent')
        active=np.flatnonzero(np.abs(a)>.003)
        if not len(active):return emit(error='silent')
        a=a[max(0,active[0]-int(sr*.03)):active[-1]+int(sr*.09)]
        fade=min(len(a)//2,int(sr*.009))
        if fade:
            a[:fade]*=np.linspace(0,1,fade)
            a[-fade:]*=np.linspace(1,0,fade)
        if parts:parts.append(np.zeros(int(sr*.18),dtype=np.float32))
        parts.append(a)
    result=np.concatenate(parts)
    result*=min(.74/max(abs(result).max(),1e-6),.125/max(np.mean(result**2)**.5,1e-6),12.)
    sf.write(job['output'],result,sr,subtype='PCM_16')
    emit(stage='mix',progress=95,samples=len(result),rate=sr)

if __name__=='__main__':
    for line in sys.stdin.buffer:
        try:main(json.loads(line.decode('utf-8')))
        except Exception as exc:
            traceback.print_exc()
            emit(error='memory' if any(s in str(exc).lower() for s in ['out of memory','allocat','1455']) else 'failed')
        emit(finished=True)
