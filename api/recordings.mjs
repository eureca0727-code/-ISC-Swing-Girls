import { put, get, del } from '@vercel/blob';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MAX_BYTES, authorized, parseId, saveRecording, byteRange, sign } from '../server/recordings.mjs';
export const config = { api:{bodyParser:false} };
export default async function handler(req, res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  try {
    if (req.method === 'POST') {
      if (!authorized(req.headers.cookie, process.env.KIOSK_SECRET)) return res.status(401).json({error:'전시 컴퓨터 설정이 필요해요.'});
      if (req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).end();
      if (Number(req.headers['content-length']) > MAX_BYTES) return res.status(413).end();
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>MAX_BYTES)return res.status(413).end();chunks.push(chunk);}
      const result=await saveRecording({put},Buffer.concat(chunks),req.headers['content-type'] || '');
      return res.status(201).json({...result,videoUploadKey:sign('video:'+result.id,process.env.KIOSK_SECRET)});
    }
    if(req.method !== 'GET' && req.method !== 'HEAD')return res.status(405).end();
    const url=new URL(req.url,'https://localhost');
    const id=url.searchParams.get('id');const parsed=parseId(id);
    if(!parsed)return res.status(404).end('녹음을 찾을 수 없어요.');
    if(parsed.expired){await del(parsed.path).catch(()=>{});return res.status(410).end('다운로드 기간이 끝났어요.');}
    const result=await get(parsed.path,{access:'private',useCache:false});
    if(!result || result.statusCode!==200)return res.status(404).end('녹음을 찾을 수 없어요.');
    res.setHeader('Content-Type',result.blob.contentType || 'application/octet-stream');
    res.setHeader('Content-Disposition',`${url.searchParams.has('download')?'attachment':'inline'}; filename="swingchako.${parsed.ext}"`);
    res.setHeader('Accept-Ranges','bytes');
    const size=result.blob.size;
    res.setHeader('Content-Length',size);
    const range=req.method==='GET'?byteRange(req.headers.range,size):null;
    if(range===false){await result.stream.cancel();res.setHeader('Content-Range',`bytes */${size}`);res.setHeader('Content-Length','0');return res.status(416).end();}
    if(range){
      const bytes=Buffer.from(await new Response(result.stream).arrayBuffer());
      res.setHeader('Content-Range',`bytes ${range.start}-${range.end}/${size}`);
      res.setHeader('Content-Length',range.end-range.start+1);
      res.statusCode=206;return res.end(bytes.subarray(range.start,range.end+1));
    }
    if(req.method==='HEAD'){await result.stream.cancel();return res.status(200).end();}
    res.statusCode=200;await pipeline(Readable.fromWeb(result.stream),res);
  } catch(error) {
    if(res.headersSent)return res.end();
    res.removeHeader('Content-Length');
    const bad=['size','format'].includes(error.message);
    res.status(bad?400:503).json({error:bad?'녹음 파일 형식을 확인해주세요.':'저장이 지연되고 있어요. 다시 시도해주세요.'});
  }
}
