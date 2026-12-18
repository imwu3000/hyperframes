'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
module.exports=function(){
 const file=path.resolve(__dirname,'../../app/node_modules/hyperframes/dist/studioServer-ALX3OXQV.js');
 const added='  require("../../../../launcher/speech/routes.cjs").mount(app, projectDir, projectId);\n';
 const before=fs.readFileSync(file,'utf8'),base=before.replace(added,'');
 if(crypto.createHash('sha256').update(base).digest('hex')!=='a6ed41539b64d1733535fd153b8db7626b86b4b2b0c5161f0c20bb39b8908fa0')throw Error('Review preview server before patching');
 const anchor='  mountDesktopRoutes(app, projectDir);';
 if(base.split(anchor).length!==2)throw Error('Studio route missing');
 const next=base.replace(anchor,added+anchor);
 if(before!==next){fs.writeFileSync(file+'.speech',next);fs.renameSync(file+'.speech',file)}
};
