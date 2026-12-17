export default function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  return res.status(410).json({error:'연주 저장 기능이 종료되었어요.'});
}
