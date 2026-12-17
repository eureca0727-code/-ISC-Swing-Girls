import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await mkdir('dist',{recursive:true});
await cp('trio','dist/trio',{recursive:true,filter:src=>!src.includes('/qa/')&&!/(?:^|\/)(?:recording|stage-recorder|video-recording|mp3-worker|qrcode|lame(?:\.min)?)\.js$/.test(src)&&!/bebop-day-(clean|empty-road)\.png$|bebop-day\.png$/.test(src)});
for(const file of ['listen.html','listen.js'])await cp(file,`dist/${file}`);
await writeFile('dist/index.html','<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/trio/"><a href="/trio/">스윙착오 시작</a>');
console.log('Exhibition static build ready in dist/');
