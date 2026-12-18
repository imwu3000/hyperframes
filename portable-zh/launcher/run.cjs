'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const abs = (...parts) => path.resolve(__dirname, '..', ...parts);
const dir = name => {
  const d = abs('data',name);
  fs.mkdirSync(d,{recursive:true});
  return d;
};
const env = {...process.env};
for (const key of Object.keys(env)) {
  if (/^(HF_|HYPERFRAMES_|PUPPETEER_|NODE_|NPM_|FFMPEG|FFPROBE|ESBUILD_|CHROME_|PATH$|INIT_CWD$|PWD$|XDG_|HEYGEN_)/i.test(key)) delete env[key];
}
const browser = abs('runtime/chrome-win64/chrome.exe');
const home = dir('home');
// Make the private profile usable by Windows shell dialogs, including after relocation.
for (const folder of ['Desktop','Documents','Downloads','Pictures','Music','Videos']) {
  dir(path.join('home',folder));
}
const win = env.SystemRoot || env.SYSTEMROOT || 'C:\\Windows';
const temp = dir('temp');
Object.assign(env,{
  PATH: [abs('runtime/node'),abs('runtime/ffmpeg'),path.join(win,'System32'),win,path.join(win,'System32/WindowsPowerShell/v1.0')].join(';'),
  USERPROFILE:home, HOME:home, HOMEDRIVE:home.slice(0,2), HOMEPATH:home.slice(2),
  APPDATA:dir('roaming'), LOCALAPPDATA:dir('local'), TEMP:temp, TMP:temp, TMPDIR:temp,
  NPM_CONFIG_CACHE:dir('npm'), NPM_CONFIG_USERCONFIG:abs('data/npmrc'), NPM_CONFIG_OFFLINE:'true',
  PUPPETEER_CACHE_DIR:dir('puppeteer'), PUPPETEER_EXECUTABLE_PATH:browser,
  HYPERFRAMES_BROWSER_PATH:browser, HYPERFRAMES_CONFIG_DIR:dir('home/.hyperframes'),
  HYPERFRAMES_CACHE_DIR:dir('cache'), HYPERFRAMES_NO_TELEMETRY:'1', DO_NOT_TRACK:'1',
  HYPERFRAMES_NO_UPDATE_CHECK:'1', HYPERFRAMES_NO_AUTO_INSTALL:'1', HYPERFRAMES_PREVIEW_HOST:'127.0.0.1',
  NO_PROXY:'localhost,127.0.0.1,::1', NO_COLOR:'1', HF_HOME:dir('models'), PWD:process.cwd()
});
let [mode,...args] = process.argv.slice(2);
const logName=mode==='preview' && /^preview-\d+$/.test(args[0]) ? args[0] : mode;
const cli = abs('app/node_modules/hyperframes/bin/hyperframes.mjs');
let exe = abs('runtime/node/node.exe');
if (mode === 'studio') {
  // The native file picker expands %USERPROFILE% for Desktop and other known folders.
  // Keep Chrome's profile, caches, AppData and temp local, but use the signed-in
  // Windows user's shell paths in the interactive browser only.
  const windowsHome = process.env.USERPROFILE;
  if (windowsHome && path.isAbsolute(windowsHome) && fs.statSync(windowsHome,{throwIfNoEntry:false})?.isDirectory()) {
    env.USERPROFILE = windowsHome;
    env.HOMEDRIVE = process.env.HOMEDRIVE || path.parse(windowsHome).root.replace(/[\\/]$/, '');
    env.HOMEPATH = process.env.HOMEPATH || windowsHome.slice(env.HOMEDRIVE.length);
  }
  const port = +args[0];
  if(!Number.isInteger(port)||port<1||port>65535) throw Error('Invalid port');
  const url = 'http://127.0.0.1:'+port+'/#project/'+encodeURIComponent(path.basename(process.cwd()));
  exe = browser;
  const profile = dir('studio');
  args = ['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check',
    '--disable-background-mode','--disable-background-networking','--disable-sync','--disable-component-update',
    '--disable-session-crashed-bubble','--hide-crash-restore-bubble','--disable-features=Translate',
    '--disable-breakpad','--disable-crash-reporter','--window-size=1320,860'];
  // Let Chrome finish first-run network/profile initialization before navigating to Studio.
  if (!fs.existsSync(path.join(profile,'Default','Preferences'))) {
    spawnSync(exe,[...args,'--headless','--dump-dom','about:blank'],
      {env,windowsHide:true,stdio:'ignore',timeout:12000});
  }
  args.push('--new-window','--app='+url);
} else if (mode === 'preview') {
  args = [cli, 'preview','--foreground','--no-open','--force-new','--port','3002','--json'];
} else if(mode === 'render'){
  args = [cli,'render','--output',args[0],'--fps','30','--quality','standard','--workers','2'];
} else if(mode === 'test'){
  env.CI = '1';
  args = [cli,...args];
} else throw Error('Unknown command');
const log = mode === 'test' ? null : fs.openSync(path.join(dir('logs'), logName+'.log'), 'w');
const result = spawnSync(exe,args,{env,windowsHide:mode!=='studio',stdio:log===null?'inherit':['ignore',log,log]});
if(result.error) {
  if(log!==null) fs.writeSync(log,String(result.error));
  else console.error(result.error);
}
process.exitCode = result.status ?? 1;
