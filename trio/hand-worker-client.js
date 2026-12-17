// One transferable camera frame in flight: never queue old camera images.
const HandWorker = {
  async create(full=false) {
    if(!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) throw Error('Worker camera unavailable');
    const worker=new Worker(new URL('hand-worker.js?v=cpu-1',location.href));
    const pending=new Map();let nextId=0,failed=false;
    const fail=error=>{failed=true;worker.terminate();for(const item of pending.values()){clearTimeout(item.timer);item.reject(error);}pending.clear();};
    worker.onerror=()=>fail(Error('손 인식 작업을 시작할 수 없어요'));
    worker.onmessage=({data})=>{const item=pending.get(data.id);if(!item)return;pending.delete(data.id);clearTimeout(item.timer);data.error?item.reject(Error(data.error)):item.resolve(data);};
    const request=(data,transfer=[],timeout=10000)=>new Promise((resolve,reject)=>{
      if(failed){reject(Error('손 인식 작업이 종료됐어요'));return;}
      const id=++nextId;
      const timer=setTimeout(()=>fail(Error('손 인식 응답 시간 초과')),timeout);
      pending.set(id,{resolve,reject,timer});
      try {worker.postMessage({...data,id},transfer);} catch(error){fail(error);}
    });
    try {await request({kind:'init',full},[],25000);} catch(error){fail(error);throw error;}
    return {
      worker:true,
      dispose(){fail(Error('손 인식 작업 교체'));},
      async detect(video) {
        const width=video.videoWidth,height=video.videoHeight;
        const frame=await createImageBitmap(video,{resizeWidth:320,resizeHeight:Math.round(320*height/width)});
        const {landmarks}=await request({kind:'detect',frame},[frame]);
        return landmarks.map(points=>({keypoints:points.map(p=>({x:p.x*width,y:p.y*height}))}));
      },
      detectStop(){},
    };
  },
};
