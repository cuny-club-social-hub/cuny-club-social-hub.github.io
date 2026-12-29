type Segment = {timestamp:[number|null,number|null];text:string};

export function toVtt(chunks:Segment[],duration:number) {
  const stamp = (time:number)=>new Date(Math.round(time*1000)).toISOString().slice(11,23);
  let last=0;
  const cues:string[]=[];
  for (const {timestamp:[from,to],text} of chunks) {
    const start=Math.max(last,from??last);
    const end=Math.min(duration,to??duration);
    const line=text.trim().replace(/\s+/g,' ').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    if (!line || end<=start) continue;
    cues.push(stamp(start)+' --> '+stamp(end)+'\n'+line);
    last=end;
  }
  if (!cues.length) throw Error('No speech detected');
  return 'WEBVTT\n\n'+cues.join('\n\n')+'\n';
}

export async function generateCaptions(file:File, progress:(message:string)=>void, signal:AbortSignal) {
  const context=new OfflineAudioContext(1,1,16000);
  const audio=await context.decodeAudioData(await file.arrayBuffer());
  signal.throwIfAborted();
  const mono=new Float32Array(audio.length);
  for(let c=0;c<audio.numberOfChannels;c++){
    const channel=audio.getChannelData(c);
    for(let i=0;i<mono.length;i++) mono[i]+=channel[i]/audio.numberOfChannels;
  }
  progress('Loading speech recognition. The first download may take a minute…');
  const worker=new Worker(new URL('./captions.worker.ts',import.meta.url),{type:'module'});
  try {
    const chunks=await new Promise<Segment[]>((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      worker.onerror=()=>reject(Error('Worker unavailable'));
      worker.onmessage=({data})=>{
        if(data.progress) progress(data.progress);
        else if(data.failed) reject(Error('Transcription failed'));
        else resolve(data.chunks);
      };
      worker.postMessage(mono,[mono.buffer]);
    });
    return new File([toVtt(chunks,audio.duration)],'automatic-en.vtt',{type:'text/vtt'});
  } finally {worker.terminate();}
}
