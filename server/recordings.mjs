import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
export const MAX_BYTES = 3_900_000;
export const RETENTION_MS = 3 * 86400_000;
const ID = /^(\d{13})-([a-f0-9-]{36})\.(webm|m4a|ogg|mp3)$/;
export function equal(a, b) {
  const x = Buffer.from(a || ''), y = Buffer.from(b || '');
  return x.length === y.length && timingSafeEqual(x, y);
}
export function sign(value, secret) { return createHmac('sha256', secret).update(value).digest('base64url'); }
export function kioskCookie(secret, now = Date.now()) {
  const expiry = String(now + 3 * 86400_000);
  return `${expiry}.${sign(expiry, secret)}`;
}
export function authorized(cookie, secret, now = Date.now()) {
  if (!secret) return false;
  const value = /(?:^|;\s*)swing_kiosk=([^;]+)/.exec(cookie || '')?.[1] || '';
  const [expiry, signature] = value.split('.');
  return /^\d{13}$/.test(expiry || '') && Number(expiry) > now && equal(signature, sign(expiry, secret));
}
export function parseId(id, now = Date.now()) {
  const m = ID.exec(id || '');
  if (!m || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(m[2])) return null;
  return { expires: Number(m[1]), expired: Number(m[1]) <= now, path: `recordings/${id}`, ext: m[3] };
}
export function audioExtension(type, bytes) {
  const mime = type.split(';')[0].trim();
  if (mime === 'audio/mpeg' && (bytes.toString('ascii',0,3)==='ID3' || (bytes.length>3 && bytes[0]===255 && (bytes[1]&0xe0)===0xe0 && (bytes[1]&6)!==0 && (bytes[2]&0xf0)!==0xf0))) return 'mp3';
  if (mime === 'audio/webm' && bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))) return 'webm';
  if (mime === 'audio/mp4' && bytes.toString('ascii',4,8)==='ftyp') return 'm4a';
  if (mime === 'audio/ogg' && bytes.toString('ascii',0,4)==='OggS') return 'ogg';
  return null;
}
export async function saveRecording(store, bytes, type, now = Date.now()) {
  if (!bytes.length || bytes.length > MAX_BYTES) throw new Error('size');
  const ext = audioExtension(type, bytes);
  if (!ext) throw new Error('format');
  const expires = now + RETENTION_MS;
  const id = `${expires}-${randomUUID()}.${ext}`;
  await store.put(`recordings/${id}`, bytes, { access:'private', addRandomSuffix:false, contentType:type.split(';')[0], ttlDays:3 });
  return { id, expires, url:`/listen.html?id=${encodeURIComponent(id)}` };
}

// Return null for no range and false for invalid/unsatisfiable single ranges.
export function byteRange(header,size){
 if(!header)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(header);
 if(!m || (!m[1]&&!m[2]))return false;
 let start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
 let end=m[1]?(m[2]?Math.min(size-1,Number(m[2])):size-1):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=size)return false;
 return {start,end};
}
