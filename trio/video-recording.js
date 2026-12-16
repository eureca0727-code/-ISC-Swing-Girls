// Keep this capture stream alive across performances; never capture microphone audio.
const VideoCapture={
 stream:null,recorder:null,chunks:[],blob:null,localURL:null,finishing:null,
 error:'',uploaded:false,started:false,prepareAttempted:false,mode:'video',
 mime(){return ['video/mp4;codecs=avc1.42001E,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));},
 ready(){return this.stream?.getVideoTracks().some(t=>t.readyState==='live');},
 async prepare(){
  this.prepareAttempted=true;this.error='';
  if(this.ready())return true;
  try{
   if(!HTMLCanvasElement.prototype.captureStream||!this.mime())throw Error('이 브라우저는 MP4 화면 녹화를 지원하지 않아요. 최신 크롬에서 열어주세요.');
   await StageRecorder.init();
   this.stream=StageRecorder.canvas.captureStream(REC_FPS);
   this.update();return true;
  }catch(error){this.error=error.message;this.update();return false;}
 },
 update(){const b=document.querySelector('[data-action="video"]');if(b){b.textContent=this.ready()?'● 영상 녹화 연결됨':'영상 녹화 준비';b.title=this.error||'화면과 화면 속 웹캠을 녹화합니다. 마이크는 녹음하지 않습니다.';}},
 release() {
  if (this.recorder && this.recorder.state !== 'inactive') return;
  if (this.localURL) URL.revokeObjectURL(this.localURL);
  if (this.recorder) this.recorder.ondataavailable = this.recorder.onstop = this.recorder.onerror = null;
  this.localURL = null; this.blob = null; this.recorder = null; this.chunks = []; this.finishing = null;
 },
 start(audio){
  if(this.recorder?.state==='recording')return;
  if(this.localURL)URL.revokeObjectURL(this.localURL);
  this.blob=null;this.localURL=null;this.chunks=[];this.finishing=null;this.uploaded=false;this.started=false;
  if(this.mode!=='video'||!this.ready())return;
  try{
   // Use the app's final audio mix, not tab/system sound; avoids doubled audio and outside sounds.
   const stream=new MediaStream([...this.stream.getVideoTracks(),...audio.getAudioTracks()]);
   this.recorder=new MediaRecorder(stream,{mimeType:this.mime(),videoBitsPerSecond:1200000,audioBitsPerSecond:96000});
   this.recorder.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data);};
   this.recorder.onerror=()=>{this.error='영상 녹화 중 문제가 생겼어요. 음악 파일은 별도로 저장됩니다.';};
   this.recorder.start(1000);this.started=true;
   StageRecorder.start();
   // Finalize the composed video independently of the MP3 encoder.
   this.finishing=new Promise(resolve=>{this.recorder.onstop=()=>{
    if(this.chunks.length){this.blob=new Blob(this.chunks,{type:'video/mp4'});this.localURL=URL.createObjectURL(this.blob);}
    StageRecorder.stop();this.chunks=[];resolve(this.blob);
   };});
  }catch(error){StageRecorder.stop();this.error='MP4 녹화를 시작하지 못했어요. 음악 파일은 저장됩니다.';this.recorder=null;}
 },
 stop(){if(this.recorder?.state==='recording'||this.recorder?.state==='paused')this.recorder.stop();return this.finishing||Promise.resolve(null);},
 async upload(recording,onProgress){
  if(this.uploaded||!this.blob)return;
  // A connection can drop after the store accepted the file; do not upload it twice.
  const existing=await fetch('/api/video?id='+encodeURIComponent(recording.id),{signal:AbortSignal.timeout(15000)}).catch(()=>null);
  if(existing?.ok){this.uploaded=true;return;}
  if(this.blob.size>65_000_000)throw Error('영상이 커서 QR에는 음악만 담았어요.');
  const r=await fetch('/api/video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:recording.id,key:recording.videoUploadKey}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('영상 업로드 연결에 실패했어요. 음악 QR은 사용할 수 있고 영상은 다시 시도할 수 있어요.');
  const {uploadUrl}=await r.json();
  await new Promise((resolve,reject)=>{
   const xhr=new XMLHttpRequest();xhr.open('PUT',uploadUrl);xhr.timeout=180000;
   xhr.setRequestHeader('Content-Type','video/mp4');
   xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.round(e.loaded/e.total*100));};
   xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(Error('영상 업로드가 완료되지 않았어요. 아래 버튼으로 다시 시도해주세요.'));
   xhr.onerror=xhr.ontimeout=()=>reject(Error('영상 전송이 끊겼어요. 아래 버튼으로 다시 시도해주세요.'));
   xhr.send(this.blob);
  });this.uploaded=true;
 }
};
