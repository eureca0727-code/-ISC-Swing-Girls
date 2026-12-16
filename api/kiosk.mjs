import { authorized, equal, kioskCookie } from '../server/recordings.mjs';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const secret=process.env.KIOSK_SECRET;
  const configured=Boolean(secret && process.env.KIOSK_SETUP_CODE && (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID));
  if(req.method==='GET')return res.status(200).json({configured,ready:configured && authorized(req.headers.cookie,secret)});
  if(req.method!=='POST')return res.status(405).end();
  if(!configured)return res.status(503).json({error:'온라인 저장 설정이 아직 완료되지 않았어요.'});
  if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).end();
  let body;try { body=typeof req.body==='string'?JSON.parse(req.body):req.body; } catch { return res.status(400).end(); }
  const code=body?.code;
  // A long random setup code is supplied only to the exhibition operator, never bundled in JS.
  if(!equal(String(code || ''),process.env.KIOSK_SETUP_CODE))return res.status(401).json({error:'설정 코드를 확인해주세요.'});
  res.setHeader('Set-Cookie',`swing_kiosk=${kioskCookie(secret)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=259200`);
  return res.status(200).json({ready:true});
}
