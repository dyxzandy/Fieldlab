const fs=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {writeIcons}=require('./pwa-icons.cjs');

function buildPwa(html,dir){
  fs.mkdirSync(dir,{recursive:true});
  const head=[
    '<meta name="application-name" content="Fieldlab">',
    '<meta name="apple-mobile-web-app-title" content="Fieldlab">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
    '<meta name="description" content="Build experiments in mechanics, circuits and magnetism. Measure motion, map magnetic fields and customize graphs in Fieldlab.">',
    '<link rel="manifest" href="./manifest.webmanifest">',
    '<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">'
  ].join('\n');
  const hosted=html.replace('</head>',head+'\n</head>')
    .replace('href="./Fieldlab-Unity.zip" download','href="https://github.com/dyxzandy/Fieldlab/archive/refs/heads/main.zip" rel="noopener" target="_blank"');
  fs.writeFileSync(join(dir,'index.html'),hosted);
  fs.copyFileSync('manifest.webmanifest',join(dir,'manifest.webmanifest'));
  writeIcons(dir);
  const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));
  const template=fs.readFileSync('sw.js','utf8');
  const hash=createHash('sha256').update(template);
  for(const file of ['index.html','manifest.webmanifest','apple-touch-icon.png',...manifest.icons.map(i=>i.src)]){
    hash.update(file).update(fs.readFileSync(join(dir,file)))
  }
  const version=hash.digest('hex').slice(0,20);
  fs.writeFileSync(join(dir,'sw.js'),template.replaceAll('__FIELDLAB_VERSION__',version));
  console.log('Built Fieldlab web app '+version)
}
module.exports={buildPwa};
