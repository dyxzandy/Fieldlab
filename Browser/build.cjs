const fs=require('fs'),esbuild=require('esbuild');
const read=file=>fs.readFileSync(file,'utf8'), base=file=>fs.readFileSync(file).toString('base64');
fs.writeFileSync('art.json',JSON.stringify(Object.fromEntries(fs.readdirSync('art').filter(n=>n.endsWith('.svg')).map(n=>n.slice(0,-4)).map(k=>[k,'data:image/svg+xml;base64,'+base('art/'+k+'.svg')]))));
const bundle=esbuild.buildSync({entryPoints:['main.js'],platform:'browser',bundle:true,minify:true,write:false,legalComments:'inline'}).outputFiles[0].text;
const css=['style.css','workspace.css','library.css','plots.css','ruler.css','sweep.css'].map(read).join('\n').replace('FONTHERE',base('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'));
const logo=Buffer.from(require('./icons.json').brand).toString('base64');
const licences=['three/LICENSE','cannon-es/LICENSE','lucide/LICENSE','@fontsource-variable/inter/LICENSE'].map(x=>read('node_modules/'+x)).join('\n\n');
const html=read('shell.html').replace('LOGO',logo).replace('STYLEHERE',()=>css).replace('JSHERE',()=>bundle.replace(/<\/script/gi,'<\\/script')).replace('</body>',()=>'<scr'+'ipt type="text/plain" id="notices">'+licences+'</scr'+'ipt></body>');
fs.writeFileSync('../Fieldlab.html',html);
