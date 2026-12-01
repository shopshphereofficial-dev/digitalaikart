(() => {
"use strict";
const SUPABASE_URL="https://fvsddcsvdcyaqdmkbrbt.supabase.co";
const SUPABASE_KEY="sb_publishable_yUrMRDz1xz--VifdZyG19A_P3B4NU-6";
const {createClient}=window.supabase;
const client=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
let selectedFile=null,videoUrl=null,words=[],isBusy=false;
const setStatus=(message,isError=false)=>{$("status").textContent=message;$("status").style.color=isError?"#ff9b9b":"var(--cyan)";};
const setBusy=value=>{isBusy=value;$("generate").disabled=value||!selectedFile; $("generate").textContent=value?"Processing video…":"Generate captions →";};
function updateAuth(session){const user=session?.user;$("account-label").textContent=user?.email||"Not signed in";$("sign-in").classList.toggle("hidden",!!user);$("sign-out").classList.toggle("hidden",!user);$("generate").disabled=isBusy||!selectedFile||!user;if(!user)setStatus("Sign in with Google and select a video to begin.");}
client.auth.onAuthStateChange((_event,session)=>updateAuth(session));
client.auth.getSession().then(({data})=>updateAuth(data.session));
$("sign-in").addEventListener("click",async()=>{setStatus("Opening Google sign-in…");const {error}=await client.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.href,queryParams:{prompt:"select_account"}}});if(error)setStatus(error.message,true);});
$("sign-out").addEventListener("click",async()=>{const {error}=await client.auth.signOut();if(error)setStatus(error.message,true);else updateAuth(null);});
function acceptFile(file){if(!file)return;if(!file.type.startsWith("video/")){setStatus("Please choose a valid video file.",true);return;}if(file.size>500*1024*1024){setStatus("This web workspace currently accepts videos up to 500 MB.",true);return;}selectedFile=file;if(videoUrl)URL.revokeObjectURL(videoUrl);videoUrl=URL.createObjectURL(file);$("video-preview").src=videoUrl;$("video-preview").classList.remove("hidden");$("file-meta").textContent=file.name+" · "+(file.size/1024/1024).toFixed(1)+" MB";$("generate").disabled=false;setStatus("Video ready. Choose the spoken language, then generate captions.");}
$("video-file").addEventListener("change",e=>acceptFile(e.target.files[0]));
const dz=$("drop-zone");["dragenter","dragover"].forEach(name=>dz.addEventListener(name,e=>{e.preventDefault();dz.classList.add("dragover");}));["dragleave","drop"].forEach(name=>dz.addEventListener(name,e=>{e.preventDefault();dz.classList.remove("dragover");}));dz.addEventListener("drop",e=>acceptFile(e.dataTransfer.files[0]));
function formatTime(s){const ms=Math.max(0,Math.round(s*1000)),h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),sec=Math.floor(ms%60000/1000),mill=ms%1000;return [String(h).padStart(2,"0"),String(m).padStart(2,"0"),String(sec).padStart(2,"0")].join(":")+"."+String(mill).padStart(3,"0");}
function parseTranscript(data){
 let out=[];
 const walk=node=>{if(!node||typeof node!=="object")return;if(Array.isArray(node)){node.forEach(walk);return;}
  if(node.type==="word_info"&&node.text){const start=parseFloat(String(node.start_offset||"0").replace("s",""));const end=parseFloat(String(node.end_offset||"0").replace("s",""));out.push({text:String(node.text),start:Number.isFinite(start)?start:0,end:Number.isFinite(end)?end:0});}
  if(node.word&&typeof node.word==="string"&&("start" in node)&&("end" in node)){out.push({text:node.word,start:Number(node.start)||0,end:Number(node.end)||0});}
  Object.values(node).forEach(walk);
 };walk(data);
 const seen=new Set();return out.filter(w=>{const k=w.text+"|"+w.start+"|"+w.end;if(seen.has(k))return false;seen.add(k);return !!w.text.trim();}).sort((a,b)=>a.start-b.start);
}
function buildSegments(){const segments=[];for(let i=0;i<words.length;i+=5){const group=words.slice(i,i+5);if(!group.length)continue;segments.push({start:group[0].start,end:group[group.length-1].end,text:group.map(w=>w.text).join(" ")});}return segments;}
function renderCaptions(){const segments=buildSegments();$("empty-result").classList.add("hidden");$("caption-tools").classList.remove("hidden");$("word-count").textContent=words.length+" words · "+segments.length+" caption lines";$("caption-list").replaceChildren();segments.forEach((seg,i)=>{const row=document.createElement("div");row.className="caption-row";const time=document.createElement("span");time.className="caption-time";time.textContent=formatTime(seg.start);const area=document.createElement("textarea");area.value=seg.text;area.setAttribute("aria-label","Edit caption line "+(i+1));area.addEventListener("input",()=>{seg.text=area.value;});row.append(time,area);$("caption-list").append(row);});}
function srtTime(s){const ms=Math.max(0,Math.round(s*1000));return String(Math.floor(ms/3600000)).padStart(2,"0")+":"+String(Math.floor(ms%3600000/60000)).padStart(2,"0")+":"+String(Math.floor(ms%60000/1000)).padStart(2,"0")+","+String(ms%1000).padStart(3,"0");}
function download(type){const rows=[...$("caption-list").querySelectorAll("textarea")].map((el,i)=>({text:el.value.trim(),start:words[Math.min(i*5,words.length-1)]?.start||0,end:words[Math.min((i+1)*5-1,words.length-1)]?.end||0})).filter(x=>x.text);let body;if(type==="srt")body=rows.map((r,i)=>(i+1)+"\n"+srtTime(r.start)+" --> "+srtTime(r.end)+"\n"+r.text).join("\n\n");else body="WEBVTT\n\n"+rows.map(r=>formatTime(r.start)+" --> "+formatTime(r.end)+"\n"+r.text).join("\n\n");const blob=new Blob([body],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="nest-captions."+type;a.click();URL.revokeObjectURL(url);}
$("download-srt").addEventListener("click",()=>download("srt"));$("download-vtt").addEventListener("click",()=>download("vtt"));
async function extractAudio(){
 const video=$("video-preview");if(!video.duration||!Number.isFinite(video.duration))await new Promise((resolve,reject)=>{video.addEventListener("loadedmetadata",resolve,{once:true});video.addEventListener("error",()=>reject(new Error("The selected video could not be decoded.")),{once:true});});
 if(!window.MediaRecorder||!window.AudioContext)throw new Error("This browser does not support in-browser audio extraction. Try the latest Chrome browser.");
 const ctx=new AudioContext(),source=ctx.createMediaElementSource(video),dest=ctx.createMediaStreamDestination();source.connect(dest);source.connect(ctx.destination);await ctx.resume();
 const mime=["audio/webm;codecs=opus","audio/webm","audio/mp4"].find(t=>MediaRecorder.isTypeSupported(t));if(!mime)throw new Error("This browser cannot record a supported audio format.");
 const recorder=new MediaRecorder(dest.stream,{mimeType:mime,audioBitsPerSecond:96000}),chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
 const stopped=new Promise((resolve,reject)=>{recorder.onstop=()=>resolve(new Blob(chunks,{type:mime}));recorder.onerror=()=>reject(new Error("Audio extraction failed."));});
 video.pause();video.currentTime=0;recorder.start(1000);video.muted=true;await video.play();
 setStatus("Extracting audio from video… 0%");const tick=()=>{if(isBusy)setStatus("Extracting audio from video… "+Math.min(99,Math.round(video.currentTime/video.duration*100))+"%");};const timer=setInterval(tick,1000);
 await new Promise((resolve,reject)=>{video.onended=resolve;video.onerror=()=>reject(new Error("Video playback failed during audio extraction."));});
 clearInterval(timer);recorder.stop();const blob=await stopped;video.pause();video.muted=false;video.currentTime=0;source.disconnect();dest.disconnect();await ctx.close();if(blob.size<1000)throw new Error("No usable audio track was found in this video.");return new File([blob],"caption-audio.webm",{type:mime.split(";")[0]});
}
$("generate").addEventListener("click",async()=>{if(!selectedFile||isBusy)return;const {data:{session}}=await client.auth.getSession();if(!session){setStatus("Please sign in with Google first.",true);return;}setBusy(true);try{
 const audio=await extractAudio();setStatus("Sending extracted audio to Nest AI…");const form=new FormData();form.append("audio",audio,audio.name);form.append("language",$("language").value);form.append("mime",audio.type||"audio/webm");form.append("engine",$("engine").value);
 const response=await fetch(SUPABASE_URL+"/functions/v1/transcribe",{method:"POST",headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+session.access_token},body:form});const raw=await response.text();let data;try{data=JSON.parse(raw);}catch{throw new Error("Transcription service returned an unreadable response.");}if(!response.ok)throw new Error(data.error||"Caption generation failed ("+response.status+").");words=parseTranscript(data);if(!words.length)throw new Error("The service did not return timed words for this audio. Try a clearer clip or another language.");renderCaptions();setStatus("Captions generated. Review the text and download your subtitle file.");}catch(err){setStatus(err.message||"Something went wrong.",true);}finally{setBusy(false);}});
})();
