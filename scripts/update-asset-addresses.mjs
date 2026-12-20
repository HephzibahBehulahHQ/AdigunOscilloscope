// Reproducible product-local module/cache addresses; never changes the inline CSP.
import{readFile,writeFile,readdir}from'node:fs/promises';import{createHash}from'node:crypto';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,16),seen=new Set(),active=new Set();
async function update(file){if(seen.has(file))return hash(await readFile(file));if(active.has(file))throw Error('Circular public module: '+file);active.add(file);let source=await readFile(file,'utf8');for(const match of [...source.matchAll(/from '\.\/([^'?]+\.mjs)(?:\?v=[a-f0-9]{16})?'/g)]){const dependency='src/'+match[1],version=await update(dependency);source=source.replace(match[0],`from './${match[1]}?v=${version}'`)}await writeFile(file,source);active.delete(file);seen.add(file);return hash(source)}
for(const file of(await readdir('src')).filter(name=>name.endsWith('.mjs')))await update('src/'+file);
let html=await readFile('index.html','utf8');for(const file of['style.css','src/app.mjs']){const version=hash(await readFile(file));html=html.replace(new RegExp('(\\./'+file.replaceAll('.','\\.')+'\\?v=)[a-f0-9]{16}','g'),'$1'+version)}await writeFile('index.html',html);
console.log('Updated exact-byte public module and stylesheet addresses.');
