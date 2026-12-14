const {mkdirSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {Resvg}=require('@resvg/resvg-js');
const {brand}=require('./icons.json');

function writeIcons(dir){
  mkdirSync(dir,{recursive:true});
  // Extend the original blue tile through the corners. The launcher supplies
  // its own shape, including on iOS where a transparent edge can turn black.
  const background=brand.match(/<rect\b[^>]*\bfill="([^"]+)"/)?.[1];
  if(!background)throw new Error('Fieldlab logo needs a solid background.');
  // The outer dot reaches 18.76 design units from the center. A 50-unit
  // viewBox keeps it inside the maskable safe circle (radius 40% = 20).
  const maskable=brand.replace('viewBox="0 0 44 44"','viewBox="-3 -3 50 50"');
  if(maskable===brand)throw new Error('Check the maskable icon safe area after resizing the logo.');
  for(const [file,size,svg] of [
    ['icon-192.png',192,brand],
    ['icon-512.png',512,brand],
    ['apple-touch-icon.png',180,brand],
    ['maskable-512.png',512,maskable]
  ]){
    const image=new Resvg(svg,{background,fitTo:{mode:'width',value:size}}).render();
    writeFileSync(join(dir,file),image.asPng());
  }
}

module.exports={writeIcons};
