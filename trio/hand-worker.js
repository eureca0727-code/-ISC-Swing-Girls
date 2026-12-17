// MediaPipe runs off the UI thread. Only landmarks cross back to the page.
importScripts('assets/models/mediapipe-hands/hands.js');
// This SDK's worker loader includes its .tflite data in importScripts.
// Load only scripts there; model data is fetched by the modelComplexity option.
const nativeImportScripts = self.importScripts.bind(self);
self.importScripts = (...urls) => nativeImportScripts(...urls.filter(url=>/\.js(?:[?#]|$)/.test(url)));
self.createMediapipeSolutionsPackedAssets = {locateFile:file=>new URL('assets/models/mediapipe-hands/'+file,self.location.href).href};
let detector, ready, result;
self.onmessage = async ({data}) => {
  const {id,kind,frame}=data;
  try {
    if(kind==='init') {
      detector=new Hands({locateFile:file=>new URL('assets/models/mediapipe-hands/'+file,self.location.href).href});
      detector.setOptions({maxNumHands:2,useCpuInference:true,modelComplexity:data.full?1:0,minDetectionConfidence:.5,minTrackingConfidence:.5});
      detector.onResults(value=>{result=value.multiHandLandmarks || []; if(value.image && typeof value.image.close === 'function')value.image.close();});
      ready=detector.initialize(); await ready;
      // Bundled MediaPipe 0.4 creates the worker GL context but omits the
      // reference used by its input/output image bridge (set in the page path).
      if (!detector.h.K) detector.h.K=detector.h.i.GL.currentContext.GLctx;
      self.postMessage({id,ok:true});return;
    }
    await ready;
    await detector.send({image:frame});
    self.postMessage({id,landmarks:result || []});
  } catch(error) { self.postMessage({id,error:String(error.message || error)}); }
  finally { if(frame)frame.close(); }
};
