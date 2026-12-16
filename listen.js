(async()=>{
 const id=new URLSearchParams(location.search).get('id');
 const status=document.getElementById('status'),player=document.getElementById('player'),retry=document.getElementById('retry');
 retry.onclick=()=>location.reload();
 if(!/^\d{13}-[a-f0-9-]{36}\.(webm|m4a|ogg|mp3)$/.test(id||'')){status.textContent='다운로드 주소가 잘렸어요. 공연 화면의 QR을 다시 스캔해주세요.';return;}
 if(Number(id.slice(0,13))<=Date.now()){status.textContent='다운로드 기간이 끝났어요.';return;}
 document.getElementById('expiry').textContent=new Date(Number(id.slice(0,13))).toLocaleString('ko-KR',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'})+'까지 다운로드할 수 있어요.';
 if(/KAKAOTALK/i.test(navigator.userAgent))document.getElementById('inapp-help').hidden=false;
 function saveButton(button,link,getURL,filename,label){
  let file=null;
  button.onclick=async()=>{
   if(file){
    try{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'내 연주 · 스윙착오'});else link.click();}
    catch(e){if(e.name!=='AbortError')status.textContent='바로 다운로드 버튼을 눌러 저장해주세요.';}
    return;
   }
   button.disabled=true;button.textContent=label+' 준비 중…';
   try{
    const response=await fetch(await getURL(),{signal:AbortSignal.timeout(120000)});if(!response.ok)throw Error('download');
    file=new File([await response.blob()],filename,{type:response.headers.get('Content-Type')||'application/octet-stream'});
    link.href=URL.createObjectURL(file);link.download=filename;link.hidden=false;
    button.textContent=label+' 공유 · 파일에 저장';
    status.textContent='파일이 준비됐어요. 공유·저장 버튼을 한 번 더 눌러주세요.';
    if(!navigator.canShare?.({files:[file]})){link.click();button.textContent=label+' 다시 저장';}
   }catch{status.textContent='파일을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러주세요.';button.textContent=label+' 저장';}
   finally{button.disabled=false;}
  };
 }
 try{
  const audioURL='/api/recordings?id='+encodeURIComponent(id);
  const r=await fetch(audioURL,{method:'HEAD',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('audio');
  player.src=audioURL;document.getElementById('audio-section').hidden=false;
  player.onerror=()=>{status.textContent='재생이 안 되면 파일로 저장하거나 Safari에서 열어주세요.';};
  const ext=id.split('.').pop();
  saveButton(document.getElementById('save-audio'),document.getElementById('download'),async()=>audioURL,'swingchako.'+ext,ext==='mp3'?'MP3':'음악');
  status.textContent='음악과 영상을 원하는 형식으로 간직하세요.';
  const loadVideo=async()=>{
   const r=await fetch('/api/video?id='+encodeURIComponent(id),{signal:AbortSignal.timeout(15000)});
   if(!r.ok)throw Error(String(r.status));return (await r.json()).url;
  };
  try{
   const videoURL=await loadVideo();const video=document.getElementById('video-player');video.src=videoURL;
   document.getElementById('video-section').hidden=false;
   video.onerror=()=>{status.textContent='영상 연결이 만료됐거나 재생할 수 없어요. 페이지를 새로고침하거나 MP4 저장을 눌러주세요.';};
   saveButton(document.getElementById('save-video'),document.getElementById('download-video'),loadVideo,'swingchako.mp4','MP4');
  }catch(error){
   status.textContent=error.message==='404'?'이 공연은 음악 파일을 받을 수 있어요.':'음악은 준비됐어요. 영상이 안 보이면 잠시 후 다시 불러와주세요.';
   if(error.message!=='404')retry.hidden=false;
  }
  document.getElementById('save-help').hidden=false;
  const share=document.getElementById('share');share.hidden=false;
  share.onclick=async()=>{try{if(navigator.share)await navigator.share({url:location.href,title:'내 연주 · 스윙착오'});else{await navigator.clipboard.writeText(location.href);status.textContent='링크를 복사했어요.';}}catch{}};
 }catch{status.textContent='녹음을 불러오지 못했어요. 잠시 후 다시 시도해주세요.';retry.hidden=false;}
})();
