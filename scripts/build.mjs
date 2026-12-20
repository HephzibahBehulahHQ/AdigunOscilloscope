// Explicit public asset allowlist: no private Admin source, unreviewed datasets, books or credentials.
import {mkdir,rm,copyFile} from 'node:fs/promises';
const files=['assets/demo/chicago-aerial.mp4','assets/demo/chicago-aerial.jpg','assets/demo/chicago-aerial-provenance.json','assets/fonts/Rajdhani-SemiBold.ttf','assets/fonts/Rajdhani-OFL.txt','assets/brand/company-official.jpg','assets/demo/native-scope-background.mp4','assets/demo/native-scope-background.jpg','assets/demo/native-scope-background-provenance.json','index.html','style.css','src/app.mjs','src/account-ui.mjs','src/account-config.mjs','src/account-client.mjs','src/account-copy.mjs','src/native-project.mjs','src/project-store.mjs','src/interface.mjs','src/signal.mjs','src/studio.mjs','assets/brand/hephzibah-behulah-mark.png','assets/brand/hephzibah-behulah-official.jpg','CNAME','.nojekyll','.well-known/hb-product.json','resources/signal-lab-guide.md','resources/dc-plus-ac.csv','resources/aliasing-500hz-800sps.csv','resources/examples.json','assets/demo/signal-lab-walkthrough.mp4','assets/demo/signal-lab-walkthrough.jpg','assets/demo/signal-lab-walkthrough.en.vtt'];
await rm('dist',{recursive:true,force:true});
for(const file of files){await mkdir('dist/'+file.split('/').slice(0,-1).join('/'),{recursive:true});await copyFile(file,'dist/'+file);}
console.log(`Built ${files.length} reviewed static assets.`);

