/* Glitch Desktop companion pairing UI. Token remains session-local and is never sent to Glitch cloud. */
(() => {
  const tokenKey = 'glitch_desktop_bridge_token_session';
  const endpoint = 'http://127.0.0.1:8765';
  const modal = document.getElementById('desktopBridgeModal');
  const open = document.getElementById('desktopBridgeOpen');
  const close = document.getElementById('desktopBridgeClose');
  const tokenInput = document.getElementById('desktopBridgeToken');
  const status = document.getElementById('desktopBridgeStatus');
  const featureList = document.getElementById('desktopBridgeFeatures');
  const connect = document.getElementById('desktopBridgeConnect');
  if (!modal || !open) return;
  try { tokenInput.value = sessionStorage.getItem(tokenKey) || ''; } catch {}
  function show() { modal.classList.add('open'); check(); }
  function hide() { modal.classList.remove('open'); }
  open.addEventListener('click', show);
  close?.addEventListener('click', hide);
  modal.addEventListener('click', e => { if (e.target === modal) hide(); });
  async function request(path, method='GET', body=null) {
    const token=tokenInput.value.trim();
    if(!token) throw new Error('Enter your local bridge token.');
    const response=await fetch(endpoint+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(7000)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.error||'Bridge request failed ('+response.status+')');
    return data;
  }
  async function check(){
    status.textContent='Checking local companion…';featureList.textContent='';
    try{
      const info=await request('/capabilities');
      status.textContent='Connected to Glitch Desktop Companion.';
      featureList.textContent=(info.features||[]).map(v=>'• '+v.replaceAll('_',' ')).join('\n');
      try{sessionStorage.setItem(tokenKey,tokenInput.value.trim());}catch{}
      window.GlitchDesktopBridge={request,connected:true,capabilities:info.features||[]};
    }catch(error){
      status.textContent=error.message+' — start the companion on your PC and allow local-network access in your browser.';
      window.GlitchDesktopBridge={request,connected:false,capabilities:[]};
    }
  }
  connect.addEventListener('click',check);
  window.GlitchDesktopBridge={request,connected:false,capabilities:[]};
  window.GlitchDesktopBridgeRoute = async function(prompt){
    const text=String(prompt||'');
    const desktopPattern=/\b(my (pc|computer|desktop|screen|windows)|on (my )?(pc|computer|desktop)|open (app|program|file|folder|browser|vscode|vs code)|click|type (into|in)|move (the )?mouse|scroll (the|on)|take (a )?screenshot|screen ?shot|read (the )?screen|ocr|control (my )?computer|run (this|the) code|execute (this|the) code|vscode|vs code|visual studio code|whatsapp|gmail|youtube transcript|remind me|set (a )?reminder|zoom (in|out) on (my )?screen|floating (buddy|overlay)|listen for|wake word|voice mode|play (a )?game|connect ?4|wordle|hangman|browser automation|browse (my )?browser|send (an )?(email|message)|draft (an )?(email|message)|read (my )?(email|gmail)|file (create|edit|delete)|edit (the )?file|create (a )?file|desktop automation)\b/i;
    if(!desktopPattern.test(text))return null;
    const bridge=window.GlitchDesktopBridge;
    if(!bridge||!bridge.connected) return {error:'This request needs the Desktop Companion. Open Desktop Companion in the sidebar, connect it, and try again.'};
    const job=await bridge.request('/chat','POST',{prompt:text});
    let result;
    for(let i=0;i<90;i++){
      await new Promise(r=>setTimeout(r,1000));
      result=await bridge.request('/jobs/'+encodeURIComponent(job.jobId));
      if(result.status==='completed')return {reply:result.result||'Desktop agent finished.'};
      if(result.status==='error')return {error:result.error||'Desktop agent failed.'};
    }
    return {error:'Desktop task is taking longer than 90 seconds. The companion may still be processing it; check its terminal.'};
  };
})();
