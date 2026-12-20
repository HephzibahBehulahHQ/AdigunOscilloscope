import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url),html=readFileSync(new URL('index.html',root),'utf8');
const hash=(text,encoding='hex')=>createHash('sha256').update(text).digest(encoding);
test('served stylesheet, entry module and every imported module address their exact bytes',()=>{
 const paths=[...html.matchAll(/(?:href|src)="\.\/([^"?]+\.(?:css|mjs))\?v=([a-f0-9]{16})"/g)];assert.equal(paths.length,2);
 for(const[,file,version]of paths)assert.equal(hash(readFileSync(new URL(file,root))).slice(0,16),version,file);
 const app=readFileSync(new URL('src/app.mjs',root),'utf8'),imports=[...app.matchAll(/from '\.\/([^'?]+\.mjs)(?:\?v=([a-f0-9]{16}))?'/g)];assert.deepEqual(imports.map(item=>item[1]).sort(),['account-ui.mjs','interface.mjs','native-project.mjs','signal.mjs','studio.mjs']);
 for(const[,file,version]of imports)assert.equal(hash(readFileSync(new URL('src/'+file,root))).slice(0,16),version,file);
 for(const name of ['account-ui.mjs','account-client.mjs','account-copy.mjs','native-project.mjs','project-store.mjs']){const source=readFileSync(new URL('src/'+name,root),'utf8');for(const match of source.matchAll(/from '\.\/([^'?]+\.mjs)\?v=([a-f0-9]{16})'/g))assert.equal(hash(readFileSync(new URL('src/'+match[1],root))).slice(0,16),match[2],name+' -> '+match[1]);}
});
test('critical landing safeguards are permitted by CSP and logo dimensions are intrinsically compact',()=>{
 const critical=html.match(/<style>([\s\S]*?)<\/style>/)?.[1];assert.ok(critical);assert.ok(html.includes("'sha256-"+hash(critical,'base64')+"'"));
 const images=[...html.matchAll(/<img[^>]+class="identity-mark[^"]*"[^>]+width="(\d+)" height="(\d+)"/g)];assert.equal(images.length,2);for(const[,w,h]of images){assert.ok(+w<=80&&+h<=40)}
 assert.equal([...html.matchAll(/<dialog hidden id="(?:controls|measurements|tools)-panel"/g)].length,3);
});
