import { head, issueSignedToken, presignUrl } from '@vercel/blob';
import { authorized,parseId,sign,equal } from '../server/recordings.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 try{
  if(req.method==='POST'){
   if(!authorized(req.headers.cookie,process.env.KIOSK_SECRET))return res.status(401).end();
   if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).end();
   const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
   const parsed=parseId(body?.id);
   if(!parsed||parsed.expired||!equal(body?.key,sign('video:'+body.id,process.env.KIOSK_SECRET)))return res.status(403).end();
   const pathname='videos/'+body.id.replace(/\.[^.]+$/,'.mp4');
   const token=await issueSignedToken({pathname,operations:['put'],allowedContentTypes:['video/mp4'],maximumSizeInBytes:65_000_000,validUntil:Math.min(parsed.expires,Date.now()+20*60000)});
   const {presignedUrl}=await presignUrl(token,{access:'private',operation:'put',pathname,allowedContentTypes:['video/mp4'],maximumSizeInBytes:65_000_000,addRandomSuffix:false,allowOverwrite:false,ttlDays:3});
   return res.status(200).json({uploadUrl:presignedUrl});
  }
  if(req.method!=='GET')return res.status(405).end();
  const id=new URL(req.url,'https://localhost').searchParams.get('id'),parsed=parseId(id);
  if(!parsed)return res.status(404).end();
  if(parsed.expired)return res.status(410).end();
  const pathname='videos/'+id.replace(/\.[^.]+$/,'.mp4');
  const blob=await head(pathname);
  if(blob.contentType!=='video/mp4')return res.status(404).end();
  const token=await issueSignedToken({pathname,operations:['get'],validUntil:Math.min(parsed.expires,Date.now()+30*60000)});
  const {presignedUrl}=await presignUrl(token,{access:'private',operation:'get',pathname});
  return res.status(200).json({url:presignedUrl,size:blob.size,expires:parsed.expires});
 }catch(error){
  if(error.name==='BlobNotFoundError')return res.status(404).end();
  if(error instanceof SyntaxError)return res.status(400).end();
  console.error('Video storage:',error.name,error.message);
  return res.status(503).json({error:'영상 저장소에 연결하지 못했어요. 잠시 후 다시 시도해주세요.'});
 }
}
