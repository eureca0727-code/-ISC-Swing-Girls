// The standalone LGPL encoder remains replaceable in lib/lame.min.js.
importScripts('lib/lame.min.js');
self.onmessage=({data:{channels,sampleRate}})=>{
 try{
  const encoder=new lamejs.Mp3Encoder(1,sampleRate,96),chunks=[];
  const samples=channels[0].length;
  for(let offset=0;offset<samples;offset+=1152){
   const pcm=new Int16Array(Math.min(1152,samples-offset));
   for(let i=0;i<pcm.length;i++){
    let v=0;for(const channel of channels)v+=channel[offset+i]/channels.length;
    v=Math.max(-1,Math.min(1,v));pcm[i]=Math.round(v*(v<0?32768:32767));
   }
   const encoded=encoder.encodeBuffer(pcm);if(encoded.length)chunks.push(Uint8Array.from(encoded));
  }
  const tail=encoder.flush();if(tail.length)chunks.push(Uint8Array.from(tail));
  self.postMessage({chunks},chunks.map(c=>c.buffer));
 }catch(error){self.postMessage({error:error.message});}
};
