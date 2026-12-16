// Capture the final instrument mix only. No microphone or camera tracks enter this stream.
const ShowRecording = {
  destination:null, recorder:null, chunks:[], blob:null, localURL:null,
  finishing:null, uploading:false, uploadResult:null, showId:0, timer:null, mime:'',
  attach(output){
    if(this.destination)return;
    this.destination=Tone.getContext().rawContext.createMediaStreamDestination();
    output.connect(this.destination);
  },
 release() {
  if (this.recorder && this.recorder.state !== 'inactive') return;
  if (this.localURL) URL.revokeObjectURL(this.localURL);
  if (this.recorder) this.recorder.ondataavailable = this.recorder.onstop = this.recorder.onerror = null;
  this.localURL = null; this.blob = null; this.recorder = null; this.chunks = []; this.finishing = null;
 },
  start(){
    if(this.recorder?.state==='recording')return;
    this.showId++;this.chunks=[];this.blob=null;this.uploadResult=null;this.finishing=null;
    if(this.localURL){URL.revokeObjectURL(this.localURL);this.localURL=null;}
    if(!this.destination || typeof MediaRecorder==='undefined')return;
    this.mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(type=>MediaRecorder.isTypeSupported(type));
    if(!this.mime)return;
    try{
      this.recorder=new MediaRecorder(this.destination.stream,{mimeType:this.mime,audioBitsPerSecond:96000});
      this.recorder.ondataavailable=event=>{if(event.data.size)this.chunks.push(event.data);};
      this.recorder.start(1000);
      VideoCapture.start(this.destination.stream);
      // Also bound sessions that switch songs repeatedly.
      this.timer=setTimeout(()=>{if(scene==='play'&&!songEnded)endSong();},300000);
    }catch(error){this.recorder=null;console.warn('Recording unavailable',error.name);}
  },
  async toMP3(blob){
    const decoded=await Tone.getContext().rawContext.decodeAudioData(await blob.arrayBuffer());
    const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i).slice());
    return new Promise((resolve,reject)=>{
      const worker=new Worker('mp3-worker.js?v=1');
      const timeout=setTimeout(()=>{worker.terminate();reject(new Error('MP3 conversion timeout'));},45000);
      const done=()=>{clearTimeout(timeout);worker.terminate();};
      worker.onmessage=({data})=>{done();if(data.error)reject(new Error(data.error));else resolve(new Blob(data.chunks,{type:'audio/mpeg'}));};
      worker.onerror=()=>{done();reject(new Error('MP3 conversion failed'));};
      worker.postMessage({channels,sampleRate:decoded.sampleRate},channels.map(c=>c.buffer));
    });
  },
  extension(){return this.mime.includes('mpeg')?'mp3':this.mime.includes('mp4')?'m4a':this.mime.includes('ogg')?'ogg':'webm';},
  finish(){
    if(this.finishing)return this.finishing;
    clearTimeout(this.timer);
    const videoFinished=VideoCapture.stop();
    this.finishing=new Promise(resolve=>{
      if(!this.recorder || this.recorder.state==='inactive'){resolve(null);return;}
      this.recorder.onstop=async()=>{
        await videoFinished;
        this.blob=new Blob(this.chunks,{type:this.mime});
        try{this.blob=await this.toMP3(this.blob);this.mime='audio/mpeg';}
        catch(error){console.warn('Original recording retained:',error.message);}
        this.localURL=URL.createObjectURL(this.blob);this.chunks=[];resolve(this.blob);
      };
      this.recorder.onerror=()=>resolve(null);
      // Include the note release and a little reverb after the band stops.
      setTimeout(()=>{if(this.recorder.state!=='inactive')this.recorder.stop();},900);
    });
    return this.finishing;
  },
  async showResult(){
    const show=this.showId;
    const next=cueEnd.querySelector('.home-button');
    next.disabled=true;
    cueEnd.querySelector('.recording-result')?.remove();
    const panel=document.createElement('section');panel.className='recording-result';
    panel.innerHTML='<p role="status">휴대폰에서 들을 수 있도록 녹음을 준비하고 있어요…</p><div class="recording-actions"></div><div class="recording-qr"></div>';
    cueEnd.insertBefore(panel,cueEnd.querySelector('.home-button'));
    const blob=await this.finish();if(show!==this.showId)return;
    const status=panel.querySelector('[role="status"]');
    if(!blob){next.disabled=false;status.textContent='이 브라우저에서는 녹음을 만들지 못했어요. 전시에는 크롬을 사용해주세요.';return;}
    const actions=panel.querySelector('.recording-actions');
    actions.hidden=true;
    const retry=document.createElement('button');retry.type='button';retry.textContent='QR 저장 다시 시도';actions.append(retry);
    retry.onclick=()=>this.upload(panel,show,retry);
    await this.upload(panel,show,retry);
    next.disabled=false;
  },
  async upload(panel,show,button){
    if(this.uploading || !this.blob)return;
    this.uploading=true;button.disabled=true;
    const actions=panel.querySelector('.recording-actions');actions.hidden=true;
    const status=panel.querySelector('[role="status"]');status.textContent='휴대폰 다운로드를 준비하고 있어요…';
    try{
      panel.querySelector('.recording-setup')?.remove();
      if(['localhost','127.0.0.1','[::1]'].includes(location.hostname) || location.protocol==='file:'){
        status.textContent='QR 저장은 공개 전시 주소에서 사용할 수 있어요. 전시 담당자에게 알려주세요.';
        button.hidden=true;return;
      }
      const service=await fetch('/api/kiosk',{cache:'no-store',signal:AbortSignal.timeout(10000)});
      if(service.status===404 || !service.headers.get('content-type')?.includes('application/json')){
        status.textContent='QR 저장 서버가 연결되지 않았어요. 전시 담당자에게 알려주세요.';
        button.hidden=true;return;
      }
      if(!service.ok)throw new Error('저장 서버에 연결하지 못했어요. 인터넷을 확인하고 다시 시도해주세요.');
      const availability=await service.json();
      if(!availability.configured){
        status.textContent='QR 저장소 설정이 아직 완료되지 않았어요. 전시 담당자에게 알려주세요.';
        button.hidden=true;return;
      }
      if(!availability.ready){
        status.textContent='전시 담당자가 이 컴퓨터의 QR 저장 설정을 완료해야 해요.';
        const setup=document.createElement('a');setup.className='recording-setup';setup.href='/exhibition-setup.html';setup.target='_blank';setup.rel='noopener';setup.textContent='담당자 · 저장 연결 설정';panel.querySelector('.recording-actions').append(setup);
        button.textContent='설정 후 연결 확인';actions.hidden=false;return;
      }
      let result=this.uploadResult;
      if(!result){
        const response=await fetch('/api/recordings',{method:'POST',headers:{'Content-Type':this.mime},body:this.blob,signal:AbortSignal.timeout(30000)});
        if(!response.ok)throw new Error(response.status===401?'전시 컴퓨터의 온라인 저장 설정이 필요해요.':response.status===413?'녹음이 커서 QR 저장을 완료하지 못했어요. 전시 담당자에게 알려주세요.':'저장에 연결하지 못했어요. 아래 버튼으로 다시 시도해주세요.');
        result=await response.json();if(show!==this.showId)return;
        this.uploadResult=result;
      }
      let videoError='';
      if(VideoCapture.blob){
        try{await VideoCapture.upload(result,p=>{status.textContent=`영상 업로드 ${p}% · 잠시만 기다려주세요`;});}
        catch(error){videoError=error.message;}
      }
      const url=new URL(result.url,location.origin);
      if(url.origin!==location.origin)throw new Error('다운로드 주소를 확인하지 못했어요.');
      this.uploadResult=result;
      const qr=qrcode(0,'M');qr.addData(url.href);qr.make();
      const target=panel.querySelector('.recording-qr');target.innerHTML=qr.createSvgTag({cellSize:5,margin:20,scalable:true});
      status.textContent=videoError|| (VideoCapture.uploaded?'QR에서 MP4 영상과 음악을 각각 받을 수 있어요. 3일 동안 가능해요.':'QR로 음악을 가져가세요. 다운로드는 3일 동안 가능해요.');actions.hidden=!videoError;button.hidden=!videoError;if(videoError)button.textContent='영상 업로드 다시 시도';
    }catch(error){actions.hidden=false;button.hidden=false;if(show===this.showId)status.textContent=error.name==='TimeoutError'?'연결이 늦어지고 있어요. 아래 버튼으로 다시 시도해주세요.':error instanceof TypeError?'인터넷 연결을 확인한 뒤 아래 버튼으로 다시 시도해주세요.':error.message;}
    finally{this.uploading=false;button.disabled=false;}
  }
};
