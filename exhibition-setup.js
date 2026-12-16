const status=document.getElementById('status');
fetch('/api/kiosk').then(r=>r.json()).then(s=>{status.textContent=s.ready?'연결됐어요. 카메라·소리·시험 녹음 후 전시를 시작해주세요.':s.configured?'설정 코드를 입력해주세요.':'서버의 파일 저장 설정이 필요해요.';}).catch(()=>status.textContent='온라인 배포 후 사용할 수 있어요.');
document.querySelector('form').onsubmit=async event=>{
 event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;
 try{const r=await fetch('/api/kiosk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:event.target.code.value})});const data=await r.json();if(!r.ok)throw Error(data.error);event.target.reset();status.textContent='연결됐어요! 연주 화면을 열어 시험 녹음을 해주세요.';}catch(e){status.textContent=e.message;}finally{button.disabled=false;}
};
