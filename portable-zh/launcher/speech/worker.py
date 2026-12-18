"""Read project-local, decoded mono PCM fragments. No network or model downloads."""
import sys, os, json, re, pathlib, ctypes
root = pathlib.Path(__file__).resolve().parents[2] / "runtime" / "asr"
job = json.load(sys.stdin)
device = job["device"]
if device == "cuda":
    cuda_dir = os.add_dll_directory(str(root / "cuda"))
import numpy as np
from faster_whisper import WhisperModel

def emit(**obj):
    print(json.dumps(obj, ensure_ascii=True), flush=True)

def simplify(text):
    buf = ctypes.create_unicode_buffer(len(text)*2+2)
    ok = ctypes.windll.kernel32.LCMapStringEx("zh-CN",0x02000000,text,-1,buf,len(buf),None,None,0)
    return buf.value if ok else text

def timed_words(segments):
    # Use word timings, keeping punctuation attached to its word.
    for seg in segments:
        if seg.words:
            for w in seg.words:
                yield w.start, w.end, w.word
        else:
            yield seg.start, seg.end, seg.text

def recognize():
    clips = job["clips"]
    total = max(c["start"] + os.path.getsize(c["file"]) // 4 for c in clips)
    if not total:
        return emit(error="silent")
    spans = sorted((round(c["start"]/16),round((c["start"]+os.path.getsize(c["file"])//4)/16)) for c in clips)
    audio = np.zeros(total, np.float32)
    for c in clips:
        samples = np.fromfile(c["file"], np.float32)
        audio[c["start"]:c["start"] + len(samples)] += samples
    np.clip(audio, -1., 1., out=audio)
    if np.max(np.abs(audio)) < .0001:
        return emit(error="silent")
    emit(progress=18)
    model = WhisperModel(str(root / "model"), device=device, local_files_only=True,
                         compute_type="float16" if device == "cuda" else "int8",
                         cpu_threads=min(8, max(1,(os.cpu_count() or 4)//2)))
    emit(progress=22)
    segments, info = model.transcribe(audio, language=job["lang"] or None, task="transcribe",
        vad_filter=True, vad_parameters={"min_silence_duration_ms":500,"speech_pad_ms":250},
        word_timestamps=True, beam_size=5, condition_on_previous_text=False)
    emit(progress=25, language=info.language)
    cues, text, start, end = [], "", 0, 0
    def flush():
        nonlocal text
        clean = " ".join(text.split())
        if info.language == "zh":
            clean = simplify(clean)
        if clean and end > start:
            cues.append(dict(text=clean,start=start,end=end))
            emit(progress=min(98,25+int(73*end*16/total)))
        text = ""
    for a,b,word in timed_words(segments):
        a = max(0,round(a*1000))
        b = min(round(b*1000),total//16)
        if not word.strip():
            continue
        limit = 24 if info.language in ("zh","ja","ko") else 56
        if text and (a-end>550 or b-start>5500 or len(text+word)>limit or
                     (end-start>650 and re.search(r"[。？！.!?]$", text.strip()))):
            flush()
        if not text:
            start = max(cues[-1]["end"] if cues else 0,a)
        end = max(start+1,b)
        text += word
    flush()
    if not cues:
        return emit(error="silent")
    for c,next_c in zip(cues,cues[1:]+[{"start":total//16}]):
        c["end"]=min(next_c["start"],max(c["start"]+420,c["end"]+100))
    final = []
    for cue in cues:
        covered = [(a,b) for a,b in spans if a<cue["end"] and b>cue["start"]]
        if not covered:
            continue
        cue["start"] = max(cue["start"],covered[0][0])
        cue["end"] = min(cue["end"],max(b for a,b in covered))
        if cue["start"] < cue["end"]:
            final.append(cue)
    if not final:
        return emit(error="silent")
    emit(cues=final,language=info.language)
recognize()
