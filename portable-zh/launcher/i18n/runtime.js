/* HyperFrames portable Studio. This file runs in the Studio module, never in a composition. */
const __hfLocale = (() => {
  const dictionary = /*DICTIONARY*/{};
  const names = {'zh-CN':'简体中文',en:'English',ko:'한국어',ja:'日本語'};
  const column = {'zh-CN':0,en:-1,ko:1,ja:2};
  const key = 'hyperframes.portable.locale.v1';
  const subscribers = new Set();
  let lang = 'zh-CN';
  function select(next,save) {
    if (!Object.hasOwn(names,next)) return;
    lang = next;
    document.documentElement.lang = lang;
    if (save) {
      try {localStorage.setItem(key,next);} catch {}
      // The dedicated local profile can be served on different loopback ports.
      if (location.hostname==='127.0.0.1') {
        try {document.cookie='hfStudioLocale='+next+'; Path=/; Max-Age=31536000; SameSite=Strict';} catch {}
      }
    }
    subscribers.forEach(callback=>callback());
  }
  let saved;
  try {
    saved = document.cookie.match(/(?:^|;\s*)hfStudioLocale=([^;]+)/)?.[1] || localStorage.getItem(key);
  } catch {}
  select(Object.hasOwn(names,saved)?saved:lang,false);
  window.addEventListener('storage',event=>{if(event.key===key)select(event.newValue,false);});
  const subscribe = callback => {subscribers.add(callback);return ()=>subscribers.delete(callback);};
  const snapshot = () => lang;
  const useLanguage = () => f.useSyncExternalStore(subscribe,snapshot);
  function translate(value) {
    if (typeof value !== 'string' || lang==='en') return value;
    const s=value.trim();
    if(!s) return value;
    const get = k=>Object.hasOwn(dictionary,k) ? dictionary[k][column[lang]] : null;
    let result=get(s);
    if(!result) {
      const split=s.match(/^Split at ([0-9.]+)s$/);
      if(split)return get('Split at #s').replace('#',split[1]);
      const multiple=s.match(/^(Copy|Duplicate) (\d+) clips$/);
      if(multiple)return get(multiple[1]+' # clips').replace('#',multiple[2]);
      const description=s.match(/^(.+) \((\d+) effects?\)$/);
      if(description&&get(description[1]))return get(description[1])+' ('+translate(description[2]+' effects')+')';
      const keyframe=s.match(/^(Previous|Next|Add|Remove) (.+) keyframe$/);
      if(keyframe){
        const group=get(keyframe[2])||keyframe[2];
        return (get(keyframe[1]+' {group} keyframe')||s).replace('{group}',group);
      }
      if(s.startsWith('Auto ·'))return get('Auto')+s.slice(4);
      if(/^\d+ effects?$/.test(s))return s.split(' ')[0]+' '+get('effect');
      if(/^\d+[mh] ago$/.test(s))return get(s.includes('m')?'minutes ago':'hours ago').replace('#',parseInt(s));
      if(s.startsWith('fill set'))return get('fill set')+s.slice(8);
      if(/^Pick .* color$/.test(s))return get('Pick color')+' · '+s.slice(5,-6);
      if(/^(position|visual) keyframe at /.test(s))return get(s.split(' ')[0])+' · '+get('keyframes')+' · '+s.split(' ').at(-1);
      if(/^Edit .* easing after /.test(s))return get('Edit Ease…')+' '+s.slice(5).replace(' easing after ',' · ');
      if(/^.+, [0-9.]+ to [0-9.]+ seconds$/.test(s))return s.replace(/, ([0-9.]+) to ([0-9.]+) seconds$/, ' · $1–$2 s');
      if(s.startsWith('Open composition '))return get('Open composition')+' '+s.slice(17);
      if(s.startsWith('Add ')&&s.endsWith(' to timeline at playhead'))return get('Add at playhead')+' · '+s.slice(4,-24);
      if(/^(Hide|Show) track \d+$/.test(s))return get(s.split(' ')[0]+' track')+' '+s.split(' ')[2];
      if(/^(Hide|Show) .+ lanes$/.test(s))return get(s.split(' ')[0]+' lanes')+' · '+s.slice(5,-6);
      if(/^(position|visual) keyframes?$/.test(s))return get(s.split(' ')[0])+' · '+get('keyframes');
      const shortcut=s.match(/^(.+?) (\([^)]+\))$/);
      const prefix=s.match(/^(Close|Render|Download|Delete|Reset|Preview|Open|Select|Remove|Add) (.+)$/);
      if(shortcut && get(shortcut[1]))result=get(shortcut[1])+' '+(get(shortcut[2].slice(1,-1))?'('+get(shortcut[2].slice(1,-1))+')':shortcut[2]);
      else if(prefix && get(prefix[1]))result=get(prefix[1])+' '+(get(prefix[2])||prefix[2]);
      else if(s.startsWith('Timeline tool: '))result=get('Timeline tool')+' · '+(get(s.slice(15))||s.slice(15));
      else if(s.startsWith('Render progress: '))result=get('Render progress')+' '+s.slice(17);
      else if(s.startsWith('Preview volume: '))result=get('Preview volume')+' '+s.slice(16);
      else if(s.startsWith('Linked Selection on:'))result=get('Linked Selection on');
      else if(s.startsWith('Record gesture ('))result=get('Record gesture')+' '+(s.match(/\([^)]+\)/)?.[0]||'');
      else if(s.match(/^\d+ (clips|tracks|keyframes)$/))result=s.split(' ')[0]+' '+get(s.split(' ')[1]);
    }
    return result?value.replace(s,()=>result):value;
  }
  function LanguageMenu(){
    const active=useLanguage();
    const title=['界面语言','인터페이스 언어','表示言語'][column[active]]||'Interface language';
    return f.createElement('label',{className:'hf-local-language',title},
      f.createElement('svg',{width:14,height:14,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,'aria-hidden':true},
        f.createElement('circle',{cx:12,cy:12,r:9.5}),f.createElement('ellipse',{cx:12,cy:12,rx:4,ry:9.5}),
        f.createElement('path',{d:'M2.5 12h19'})),
      f.createElement('select',{'aria-label':title,id:'hf-studio-language',value:active,
        onKeyDown:e=>e.stopPropagation(),onChange:e=>select(e.target.value,true)},
        Object.entries(names).map(([id,label])=>f.createElement('option',{key:id,value:id,lang:id},label))));
  }
  // Keep the same component and key across locale changes. No DOM rewrites,
  // page reloads, changes to option values, application models or event handlers.
  function Localized({element,fields,indices,...forwarded}){
    useLanguage();
    const next={...forwarded};
    for(const k of fields){
      const value=element.props[k];
      if(k==='title'&&element.props['data-badge']==='fx'&&typeof value==='string'&&lang!=='en'){
        next[k]=value.split(' · ').map(item=>{
          const preset=item.match(/^(Voice|Look): (.+)$/);
          return preset?translate(preset[1])+' · '+translate(preset[2]):translate(item);
        }).join(' · ');
      }else next[k]=k==='options'?value.map(o=>({...o,label:translate(o.label)})):translate(value);
    }
    if(indices.length){
      const items=element.props.children.slice();
      for(const i of indices)items[i]=translate(items[i]);
      if(lang!=='en'&&items.at(-1)==='s'&&[' layer',' render'].includes(element.props.children.at(-2)))items.pop();
      if(lang!=='en'&&element.props.className==='hf-fx-preset-count'&&items.at(-1)==='s')items.pop();
      next.children=items;
    }
    return f.cloneElement(element,next);
  }
  function ui(fields,indices,element){
    if (!fields.some(k=>typeof element.props[k]==='string') &&
        !indices.some(i=>typeof element.props.children[i]==='string')) return element;
    return f.createElement(Localized,{key:element.key??undefined,element,fields,indices});
  }
  const css=document.createElement('style');
  css.textContent=[
    '.hf-local-language{display:inline-flex;align-items:center;flex:none;gap:4px;height:26px;padding:0 6px;border:1px solid var(--color-border-strong,#8886);border-radius:6px;color:var(--color-text-1,inherit);font:500 12px/1.2 system-ui,sans-serif}',
    '.hf-local-language select{min-width:65px;cursor:pointer;border:none;background:transparent;color:inherit;font:inherit;outline-offset:2px}',
    '.hf-local-language option{background:var(--color-surface,Canvas);color:var(--color-text-1,CanvasText)}',
    '.hf-local-language:focus-within{outline:2px solid #22b28b}',
    '@media(max-width:1080px){.hf-local-language svg{display:none}.hf-local-language{padding:0 3px}}',
    '@media(max-width:920px){[data-testid="header-open-in-desktop"]{display:none!important}}',
    'html:lang(ko) .hf-dock-tab-label,html:lang(ja) .hf-dock-tab-label,html:lang(zh) .hf-dock-tab-label{white-space:nowrap;letter-spacing:0}',
    'html:not(:lang(en)) button{letter-spacing:normal}'
  ].join('\n');
  document.head.appendChild(css);
  return {ui,LanguageMenu,translate,useLanguage};
})();
