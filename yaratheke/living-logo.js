// Test-only client renderer. No voice/model calls here; audio comes from the existing
// authorized Faithman endpoint. The MP4 cache is per browser and versioned by audio key.
const VERSION='dominion1st-logo-v1.3';
const ART='./emblem/dominion1st-emblem-720.webp';
const SIZE=720,FPS=30,ART_SIZE=620,RING=326;
const MIME=['video/mp4;codecs="avc1.42001f,mp4a.40.2"','video/mp4;codecs="avc1.42e01e,mp4a.40.2"','video/mp4;codecs="avc1.4d001f,mp4a.40.2"','video/mp4;codecs="avc1,mp4a.40.2"','video/mp4'];
export function mp4Format(){
  if(typeof MediaRecorder==='undefined'||typeof MediaRecorder.isTypeSupported!=='function')return '';
  return MIME.find(m=>MediaRecorder.isTypeSupported(m))||'';
}
function db(){
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open('dominion1st-living-logo',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('videos');
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
}
async function cached(key,blob){
  let store;
  try{
    store=await db();
    return await new Promise((resolve,reject)=>{
      const trx=store.transaction('videos',blob?'readwrite':'readonly'),os=trx.objectStore('videos');
      const req=blob?os.put(blob,key):os.get(key);
      trx.oncomplete=()=>resolve(blob||req.result||null);trx.onerror=()=>reject(trx.error);trx.onabort=()=>reject(trx.error);
    });
  }catch(e){return null;}finally{if(store)store.close();}
}
function makeDialog(){
  const d=document.createElement('dialog');d.style.cssText='width:min(92vw,420px);max-height:90vh;border:1px solid #d6b75d;border-radius:18px;background:#081943;color:#fff;padding:18px;box-shadow:0 15px 50px #0007;text-align:center';
  d.innerHTML='<h2 style="margin:0 0 10px;font:700 1.3rem Georgia,serif;color:#f1d58d">Dominion1st Living Audio Logo</h2><canvas width="720" height="720" aria-label="Living Audio Logo preview" style="width:min(100%,280px);height:auto;border-radius:12px;display:block;margin:auto"></canvas><p id="logoNotice" role="status" aria-live="polite">Preparing Faithman audio…</p><progress max="100" value="0" style="width:100%"></progress><p style="font-size:.85rem;color:#d6e3ff">Keep this page open and in view while the MP4 is rendered.</p><a hidden style="display:none;color:#091943;background:#e5c36e;padding:12px;border-radius:10px;font-weight:700;text-decoration:none">Download MP4</a><button type="button" style="margin:10px auto 0;padding:9px 18px;color:#fff;border:1px solid #d6b75d;background:#102c77;border-radius:8px;display:block">Close</button>';
  document.body.appendChild(d);d.showModal();
  let stop=null,locked=true,blobUrl='';
  const close=()=>{if(locked)return;if(stop)stop();if(blobUrl)URL.revokeObjectURL(blobUrl);d.close();d.remove();};
  const button=d.querySelector('button');button.disabled=true;button.onclick=close;
  d.addEventListener('cancel',e=>{e.preventDefault();if(!locked)close();});
  return {
    canvas:d.querySelector('canvas'),
    status:(m,p)=>{d.querySelector('[role=status]').textContent=m;if(typeof p==='number')d.querySelector('progress').value=p;},
    didFinish:(blob,name)=>{const a=d.querySelector('a');blobUrl=URL.createObjectURL(blob);a.href=blobUrl;a.download=name;a.hidden=false;a.style.display='inline-block';a.click();locked=false;button.disabled=false;button.textContent='Close';},
    canCancel:(fn)=>{stop=fn;locked=false;button.disabled=false;button.textContent='Cancel render';},
    failed:()=>{locked=false;stop=null;button.disabled=false;button.textContent='Close';},
  };
}
function loadedImage(){
  return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Official emblem could not be loaded.'));im.src=ART;});
}
function draw(canvas,art,energy,frequency,t){
  const c=canvas.getContext('2d'),mid=SIZE/2;
  const bg=c.createRadialGradient(mid,mid,80,mid,mid,520);bg.addColorStop(0,'#122758');bg.addColorStop(.75,'#060f28');bg.addColorStop(1,'#030815');c.fillStyle=bg;c.fillRect(0,0,SIZE,SIZE);
  c.strokeStyle='rgba(60,133,230,.65)';c.lineWidth=2;c.beginPath();c.arc(mid,mid,RING,0,2*Math.PI);c.stroke();
  for(let j=0;j<96;j++){
    const a=j*Math.PI*2/96-Math.PI/2;
    const b=frequency?frequency[(j%16+2)*2]/255:0,e=Math.min(1.45,energy*(.6+.28*b+.12*Math.sin(a*5+t*3)));
    const gold=j%12<2;c.strokeStyle=gold?'rgba(238,187,74,'+(.45+Math.min(.55,e*.6))+')':'rgba(65,155,255,'+(.36+Math.min(.64,e*.65))+')';c.lineWidth=4;c.lineCap='round';
    c.beginPath();c.moveTo(mid+Math.cos(a)*(RING-2),mid+Math.sin(a)*(RING-2));c.lineTo(mid+Math.cos(a)*(RING+4+e*13),mid+Math.sin(a)*(RING+4+e*13));c.stroke();
  }
  const k=Math.min(ART_SIZE/art.naturalWidth,ART_SIZE/art.naturalHeight),w=art.naturalWidth*k,h=art.naturalHeight*k;c.drawImage(art,(SIZE-w)/2,(SIZE-h)/2,w,h);
}
export function mp4SampleEntries(bytes){
  const view=new DataView(bytes),out=[];
  const fourcc=p=>String.fromCharCode(view.getUint8(p),view.getUint8(p+1),view.getUint8(p+2),view.getUint8(p+3));
  const walk=(start,end,depth=0)=>{
    if(depth>12)return;
    for(let pos=start;pos+8<=end;){
      let length=view.getUint32(pos),header=8;const type=fourcc(pos+4);
      if(length===1){if(pos+16>end)return;const big=view.getBigUint64(pos+8);if(big>BigInt(Number.MAX_SAFE_INTEGER))return;length=Number(big);header=16;}
      else if(length===0)length=end-pos;
      if(length<header||pos+length>end)return;
      if(['moov','trak','mdia','minf','stbl'].includes(type))walk(pos+header,pos+length,depth+1);
      else if(type==='stsd'&&pos+header+8<=pos+length){
        let p=pos+header+8;const count=view.getUint32(pos+header+4);
        for(let i=0;i<count&&p+8<=pos+length;i++){const len=view.getUint32(p);if(len<8||p+len>pos+length)break;out.push(fourcc(p+4));p+=len;}
      }
      pos+=length;
    }
  };
  walk(0,bytes.byteLength);return out;
}
async function checkMP4(blob){
  if(!blob||blob.size<1024||!blob.type.startsWith('video/mp4'))throw Error('The browser did not return a playable MP4.');
  const data=await blob.arrayBuffer(),head=new Uint8Array(data);
  if(String.fromCharCode(...head.slice(4,8))!=='ftyp')throw Error('The exported file is not an MP4 container.');
  const entries=mp4SampleEntries(data);
  if(!entries.some(x=>x==='avc1'||x==='avc3')||!entries.includes('mp4a'))throw Error('This browser did not export H.264/AAC MP4 ('+(entries.join(', ')||'no sample entries')+'). Your Faithman recording is unchanged.');
}
async function checkEncoder(ctx,canvas,mime){
  // Verify the codecs with a short silent clip before fetching or generating a narration.
  const source=ctx.createBufferSource();source.buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.35),ctx.sampleRate);
  const dest=ctx.createMediaStreamDestination();source.connect(dest);
  const video=canvas.captureStream(15),stream=new MediaStream([...dest.stream.getAudioTracks(),...video.getVideoTracks()]);
  const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:300000,audioBitsPerSecond:64000}),parts=[];
  return await new Promise((resolve,reject)=>{
    let timeout=0,frame=0;
    const cleanup=()=>{clearTimeout(timeout);clearInterval(frame);stream.getTracks().forEach(t=>t.stop());};
    rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
    rec.onerror=()=>{cleanup();reject(Error('MP4 encoder preflight failed. No voice generation was requested.'));};
    rec.onstop=async()=>{cleanup();try{await checkMP4(new Blob(parts,{type:'video/mp4'}));resolve();}catch(e){reject(e);}};
    try{rec.start(100);source.start();const c=canvas.getContext('2d');let tick=false;frame=setInterval(()=>{tick=!tick;c.fillStyle=tick?'#081943':'#091a44';c.fillRect(0,0,2,2);},80);source.onended=()=>setTimeout(()=>{if(rec.state!=='inactive')rec.stop();},150);timeout=setTimeout(()=>{if(rec.state!=='inactive')rec.stop();},1800);}
    catch(e){cleanup();reject(e);}
  });
}
// Estimate active-speech RMS to set a useful listening level without flattening
// the intentionally different sentence levels. The compressor catches only peaks.
export function speechGain(buffer){
  const a=buffer.getChannelData(0),step=Math.max(1,Math.floor(buffer.sampleRate*.4));
  let sum=0,n=0;
  for(let i=0;i<a.length;i+=step){let sq=0,count=0;for(let j=i;j<Math.min(i+step,a.length);j+=4){sq+=a[j]*a[j];count++;}const rms=Math.sqrt(sq/Math.max(1,count));if(rms>.006){sum+=sq;n+=count;}}
  if(!n||sum===0)throw Error('The cached recording is silent.');
  return Math.max(.8,Math.min(4.5,.15/Math.sqrt(sum/n)));
}
async function render(ctx,ui,buffer,art,mime){
  const canvas=ui.canvas;
  if(!canvas.captureStream)throw Error('This browser does not support canvas video export.');
  const src=ctx.createBufferSource();src.buffer=buffer;
  const gain=ctx.createGain();gain.gain.value=speechGain(buffer);
  const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-3;limiter.knee.value=2;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.18;
  const dest=ctx.createMediaStreamDestination();dest.channelCount=2;
  const analyser=ctx.createAnalyser();analyser.fftSize=1024;
  src.connect(gain).connect(limiter).connect(analyser).connect(dest);
  const wave=new Float32Array(analyser.fftSize),freq=new Uint8Array(analyser.frequencyBinCount);
  draw(canvas,art,0,null,0);
  const video=canvas.captureStream(FPS),stream=new MediaStream([...dest.stream.getAudioTracks(),...video.getVideoTracks()]);
  const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1400000,audioBitsPerSecond:160000});
  const parts=[];let raf=0,cancelled=false,finished=false,energy=0,stopTimer=0;
  const start=ctx.currentTime+.6,duration=buffer.duration+1.2;
  return await new Promise((resolve,reject)=>{
    const cleanup=()=>{cancelAnimationFrame(raf);clearTimeout(stopTimer);document.removeEventListener('visibilitychange',vis);stream.getTracks().forEach(t=>t.stop());};
    const abort=(message)=>{if(finished)return;cancelled=true;finished=true;try{src.stop();}catch(e){}try{if(rec.state!=='inactive')rec.stop();}catch(e){}cleanup();reject(Error(message));};
    const vis=()=>{if(document.hidden)abort('Render stopped because the page went into the background. Your Faithman audio is still cached; retry at no additional voice cost.');};
    ui.canCancel(()=>abort('Render cancelled. Faithman audio remains cached.'));
    document.addEventListener('visibilitychange',vis);
    rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
    rec.onerror=()=>abort('MP4 recording failed. Faithman audio remains cached.');
    rec.onstop=async()=>{if(cancelled||finished)return;finished=true;cleanup();try{const blob=new Blob(parts,{type:'video/mp4'});await checkMP4(blob);resolve(blob);}catch(e){reject(e);}};
    const frame=()=>{if(finished||cancelled)return;if(ctx.state==='suspended')return abort('Audio context was suspended; retry with the page visible.');analyser.getFloatTimeDomainData(wave);analyser.getByteFrequencyData(freq);let rms=0;for(const n of wave)rms+=n*n;rms=Math.sqrt(rms/wave.length);energy+=((Math.min(1.45,rms*7))-energy)*.32;
      const elapsed=Math.max(0,ctx.currentTime-start+.6);draw(canvas,art,energy,freq,elapsed);ui.status('Rendering MP4 — '+Math.min(99,Math.floor(100*elapsed/duration))+'%',Math.min(99,100*elapsed/duration));raf=requestAnimationFrame(frame);};
    try{rec.start(1000);src.start(start);src.onended=()=>{stopTimer=setTimeout(()=>{if(rec.state!=='inactive')rec.stop();},600);};frame();}
    catch(e){abort('Could not start the MP4 render: '+e.message);}
  });
}
export async function createLivingLogo({title,resolveAudio,onFinished}){
  // Support check precedes any paid narration request. No microphone or camera permission.
  const mime=mp4Format(),AudioCtx=window.AudioContext||window.webkitAudioContext;
  let ui,ctx;
  try{
    ui=makeDialog();
    if(!mime||!AudioCtx||!HTMLCanvasElement.prototype.captureStream){const missing=[!mime?'MP4 encoder':null,!AudioCtx?'Web Audio':null,!HTMLCanvasElement.prototype.captureStream?'canvas video capture':null].filter(Boolean).join(', ');ui.status('MP4 export unavailable on this browser ('+missing+'). Your existing Faithman recording is unchanged. No voice charge.');ui.failed();return;}
    ctx=new AudioCtx();await ctx.resume();
    const art=await loadedImage();draw(ui.canvas,art,0,null,0);
    ui.status('Checking H.264/AAC export support…');await checkEncoder(ctx,ui.canvas,mime);draw(ui.canvas,art,0,null,0);
    const current=await resolveAudio(ui.status);
    if(!current){ui.status('No new audio was generated.');ui.failed();return;}
    const key=[VERSION,current.id,current.key].join('|'),name=(title||'Teaching').replace(/[^\p{L}\p{N}]+/gu,'_').replace(/^_+|_+$/g,'').slice(0,90)+'_Dominion1st_Living_Audio_Logo.mp4';
    let result=await cached(key);
    if(result){await checkMP4(result);ui.status('Saved MP4 reused — no voice charge.',100);ui.didFinish(result,name);onFinished?.();return;}
    ui.status('Loading cached Faithman recording…');
    const res=await fetch(current.url,{cache:'no-store'});if(!res.ok)throw Error('Cached Faithman recording is unavailable.');
    const buffer=await ctx.decodeAudioData(await res.arrayBuffer());
    if(!Number.isFinite(buffer.duration)||buffer.duration<.2)throw Error('Cached recording is empty.');
    if(document.hidden)throw Error('Keep the page visible during rendering.');
    result=await render(ctx,ui,buffer,art,mime);
    const saved=await cached(key,result);
    ui.status(saved?'MP4 ready and saved on this device.':'MP4 ready. Download to save it on this device.',100);
    ui.didFinish(result,name);onFinished?.();
  }catch(e){if(ui){ui.status(String(e.message||e));ui.failed();}else alert(String(e.message||e));}
  finally{try{if(ctx)await ctx.close();}catch(e){}}
}
