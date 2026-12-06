// Explicit public asset allowlist: no Admin source, datasets, books or credentials.
import {mkdir,rm,copyFile} from 'node:fs/promises';
const files=['index.html','style.css','src/app.mjs','src/signal.mjs','CNAME','.nojekyll','.well-known/hb-product.json'];
await rm('dist',{recursive:true,force:true});
for(const file of files){await mkdir('dist/'+file.split('/').slice(0,-1).join('/'),{recursive:true});await copyFile(file,'dist/'+file);}
console.log(`Built ${files.length} reviewed static assets.`);
