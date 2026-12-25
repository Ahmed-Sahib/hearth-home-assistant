import { loadSettings, saveSettings, testConnection, analyzePhoto } from './model.js';

const paths = {
  brand:'<path d="M4 13 12 6l8 7v9h-6v-6h-4v6H4Z"/><path d="M13 7c0-5 5-6 8-5-1 5-4 7-8 5Z" fill="currentColor" stroke="none"/>',
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  laundry:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M4 7h16M7 4.5h.01M10 4.5h.01"/><circle cx="12" cy="14" r="4.5"/><path d="M8 14c2 2 4-2 8 0"/>',
  fridge:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 10h14M8 5v2M8 14v4"/>',
  oven:'<rect x="3" y="3" width="18" height="19" rx="2"/><path d="M3 8h18M7 5.5h.01M12 5.5h.01M17 5.5h.01"/><rect x="6" y="11" width="12" height="8" rx="1"/><path d="M9 14h6"/>',
  bookmark:'<path d="M6 3h12v19l-6-4-6 4Z"/>',
  settings:'<path d="m10 3-.8 2.2-2 .8L5 5l-2 3 1.6 1.8-.2 2.2L3 14l2 3 2.4-.5 1.8 1.2L10 20h4l.8-2.3 1.8-1.2 2.4.5 2-3-1.4-2 .1-2.2L21 8l-2-3-2.2 1-2-.8L14 3Z"/><circle cx="12" cy="11.5" r="3"/>',
  cpu:'<rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  shield:'<path d="m12 2 8 3v6c0 5-4 8-8 11-4-3-8-6-8-11V5Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4M12 17h.01"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  sparkles:'<path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2ZM20 2v4M18 4h4"/>',
  camera:'<path d="M8 6 9.5 3h5L16 6h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
  leaf:'<path d="M20 3C10 2 3 6 4 14c1 6 8 8 12 4 4-4 3-10 4-15Z"/><path d="M3 22 15 10M8 17l-1-6M12 13l5 1"/>',
  'check-circle':'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-5 4 3 4-6 4 6"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 15v5a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-5"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  x:'<path d="m6 6 12 12M6 18 18 6"/>',
  plug:'<path d="M8 2v5M16 2v5M6 7h12v4a6 6 0 0 1-12 0ZM12 17v5"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.sparkles}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
const $ = id => document.getElementById(id);
const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const assistants = {
  laundry:{title:'Laundry, without the guesswork.',label:'Laundry assistant',eyebrow:'A LITTLE CARE GOES A LONG WAY',description:'Let’s find the right care for your favorite things.',hint:'A care label, a pile of clothes, or your washing machine controls.',placeholder:'For example: Can I wash these together? The sweater is wool.',chips:['Which wash cycle?','Can I wash these together?','Help me read this care label'],tip:'A clear, close photo of the care label helps your assistant give more useful advice.',note:'Follow garment care labels and your washing machine manual. If a label is unclear, check before washing.'},
  fridge:{title:'Something good is in your fridge.',label:'Fridge assistant',eyebrow:'A FRESH IDEA FOR EVERYDAY',description:'Make the most of what you already have at home.',hint:'Show your fridge shelf or lay out a few ingredients.',placeholder:'For example: What could I make for two people in 20 minutes?',chips:['What can I cook?','A quick dinner idea','How should I store these?'],tip:'Lay ingredients out in good light. Mention any dietary preferences or ingredients you need to use soon.',note:'Photos cannot confirm food freshness. Check dates, storage conditions, and ingredients before cooking.'},
  oven:{title:'A little confidence in the kitchen.',label:'Oven assistant',eyebrow:'GOOD THINGS ARE COOKING',description:'Find a thoughtful next step for what’s cooking.',hint:'A dish you’re making, an oven dial, or cooking instructions.',placeholder:'For example: Which oven setting should I use for these vegetables?',chips:['Which oven setting?','Time and temperature?','Explain these oven symbols'],tip:'Include the dish and its size, or take a close photo of the oven symbols for help with settings.',note:'Cooking times are estimates. Check your appliance manual and use a food thermometer to confirm safe doneness.'},
};
let settings = loadSettings();
let route = '';
let photo = null;
let currentResult = null;
let analysisController = null;
let connectionController = null;
let cameraStream = null;
let cameraSession = 0;
let photoSession = 0;
let toastTimer;
let verifiedSettings = '';
const settingsFingerprint = value => JSON.stringify([value.provider,value.endpoint.trim().replace(/\/+$/,''),value.model.trim(),value.apiKey,value.useProxy]);
function showToast(message) { $('toast').textContent=message; $('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true;},3500); }
function readHistory(){try{const data=JSON.parse(localStorage.getItem('hearth.suggestions.v1')||'[]');return Array.isArray(data)?data.filter(v=>v&&assistants[v.assistant]&&typeof v.text==='string'&&typeof v.id==='string'&&typeof v.date==='string').slice(0,30):[];}catch{return [];}}
function updateSavedCount(){const count=readHistory().length;$('saved-count').textContent=count;$('saved-count').hidden=!count;}
function updateStatus(connected=false){$('sidebar-status').textContent=connected?'Local model connected':'Your local AI';$('sidebar-status-detail').textContent=connected?settings.model:'Connect to get started';$('sidebar-dot').classList.toggle('connected',connected);$('analysis-model').textContent=`${settings.model} · ${local&&settings.useProxy?'local connection':'direct connection'}`;}
function resultState(state){['empty','loading','content','error'].forEach(name=>{$(`result-${name}`).hidden=name!==state;});document.querySelector('.workspace-result').setAttribute('aria-busy',String(state==='loading'));}
function refreshAnalyze(){const busy=!!analysisController;$('analyze-button').disabled=!photo||busy;$('analyze-button').innerHTML=icon('sparkles')+(busy?'Taking a look…':'Get suggestions');}
function cancelAnalysis(){if(analysisController){analysisController.abort();analysisController=null;refreshAnalyze();resultState('empty');}}
function clearPhoto(){photoSession++;photo=null;$('photo-input').value='';$('preview-image').removeAttribute('src');$('photo-preview').hidden=true;$('upload-placeholder').hidden=false;$('input-error').hidden=true;refreshAnalyze();}
function navigate(){const next=location.hash.slice(1)||'home';const valid=next==='saved'||assistants[next]?next:'home';if(route===valid)return;cancelAnalysis();stopCamera();if($('camera-dialog').open)$('camera-dialog').close();route=valid;clearPhoto();currentResult=null;$('question').value='';$('view-home').hidden=route!=='home';$('view-saved').hidden=route!=='saved';$('view-assistant').hidden=!assistants[route];document.querySelectorAll('[data-route]').forEach(el=>{el.classList.toggle('active',el.dataset.route===route);if(el.dataset.route===route)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});$('breadcrumb-label').textContent=route==='home'?'Overview':route==='saved'?'Saved suggestions':assistants[route].label;$('settings-nav').classList.remove('active');$('menu-button').setAttribute('aria-expanded','false');document.querySelector('.sidebar').classList.remove('open');syncNavigation();if(assistants[route]){const data=assistants[route];$('assistant-eyebrow').textContent=data.eyebrow;$('assistant-title').textContent=data.title;$('assistant-description').textContent=data.description;$('assistant-heading-icon').innerHTML=icon(route);$('photo-hint').textContent=data.hint;$('question').placeholder=data.placeholder;$('result-tip').textContent=data.tip;$('guidance-note').textContent=data.note;$('prompt-chips').replaceChildren();data.chips.forEach(text=>{const b=document.createElement('button');b.type='button';b.className='prompt-chip';b.textContent=text;b.addEventListener('click',()=>{$('question').value=text;$('question').focus();});$('prompt-chips').append(b);});resultState('empty');}if(route==='saved')renderHistory();window.scrollTo({top:0,behavior:'instant'});}

async function preparePhoto(file){
  const session=++photoSession;
  $('input-error').hidden=true;
  if(!file)return;
  if(file.size>15*1024*1024){photoError('This photo is larger than 15 MB. Choose a smaller image.');return;}
  if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)){photoError('Choose a JPG, PNG, WebP or GIF photo.');return;}
  try{
    const url=URL.createObjectURL(file);
    const image=new Image();
    try {image.src=url;await image.decode();if(session!==photoSession)return;const longest=Math.max(image.naturalWidth,image.naturalHeight);if(!longest||image.naturalWidth*image.naturalHeight>80000000)throw new Error('Try a smaller photo. This image has too many pixels.');const scale=Math.min(1,1600/longest);const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);photo={dataUrl:canvas.toDataURL('image/jpeg',.88),name:file.name};} finally {URL.revokeObjectURL(url);}
    if(session!==photoSession)return;
    cancelAnalysis();currentResult=null;resultState('empty');$('preview-image').src=photo.dataUrl;$('preview-image').alt=`Your photo: ${file.name}`;$('photo-name').textContent=file.name;$('upload-placeholder').hidden=true;$('photo-preview').hidden=false;refreshAnalyze();
  }catch(error){if(session===photoSession)photoError(error.message==='The source image cannot be decoded.'?'This image could not be opened. Try another photo.':error.message||'This image could not be opened. Try another photo.');}
}
function photoError(message){$('input-error').textContent=message;$('input-error').hidden=false;$('photo-input').value='';}
$('upload-photo').addEventListener('click',()=>$('photo-input').click());
$('photo-input').addEventListener('change',()=>preparePhoto($('photo-input').files[0]));
$('remove-photo').addEventListener('click',()=>{cancelAnalysis();clearPhoto();currentResult=null;resultState('empty');});
['dragenter','dragover'].forEach(name=>$('drop-zone').addEventListener(name,event=>{event.preventDefault();$('drop-zone').classList.add('dragover');}));
['dragleave','drop'].forEach(name=>$('drop-zone').addEventListener(name,event=>{event.preventDefault();$('drop-zone').classList.remove('dragover');}));
$('drop-zone').addEventListener('drop',event=>{const file=event.dataTransfer?.files[0];if(file)preparePhoto(file);});

function stopCamera(){cameraSession++;cameraStream?.getTracks().forEach(track=>track.stop());cameraStream=null;$('camera-video').srcObject=null;$('capture-photo').disabled=true;}
async function startCamera(){stopCamera();const session=cameraSession;$('camera-error').hidden=true;$('camera-pending').hidden=false;$('camera-dialog').showModal();if(!navigator.mediaDevices?.getUserMedia){$('camera-pending').hidden=true;$('camera-error').textContent='Camera access needs HTTPS or localhost and a supported browser. You can upload a photo instead.';$('camera-error').hidden=false;return;}try{const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1600}},audio:false});if(session!==cameraSession||!$('camera-dialog').open){stream.getTracks().forEach(track=>track.stop());return;}cameraStream=stream;const video=$('camera-video');video.srcObject=stream;await video.play();if(session!==cameraSession)return;$('camera-pending').hidden=true;$('capture-photo').disabled=false;}catch(error){if(session!==cameraSession)return;stopCamera();$('camera-pending').hidden=true;$('camera-error').textContent=error.name==='NotAllowedError'?'Camera permission was declined. Allow camera access in your browser, or upload a photo instead.':error.name==='NotFoundError'?'No camera was found. Connect a camera or upload a photo instead.':'Your camera could not be opened. Check whether another app is using it, or upload a photo instead.';$('camera-error').hidden=false;}}
$('take-photo').addEventListener('click',startCamera);
$('camera-dialog').addEventListener('close',stopCamera);
$('camera-dialog').addEventListener('cancel',stopCamera);
$('camera-upload').addEventListener('click',()=>{$('camera-dialog').close();$('photo-input').click();});
$('capture-photo').addEventListener('click',()=>{const video=$('camera-video');if(!video.videoWidth)return;const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d').drawImage(video,0,0);const captureRoute=route;const capturePhotoSession=photoSession;canvas.toBlob(blob=>{if(blob&&route===captureRoute&&photoSession===capturePhotoSession)preparePhoto(new File([blob],'Camera photo.jpg',{type:'image/jpeg'}));},'image/jpeg',.9);$('camera-dialog').close();});
window.addEventListener('pagehide',()=>{stopCamera();cancelAnalysis();});

$('analyze-button').addEventListener('click',async()=>{
  if(!photo||!assistants[route]||analysisController)return;
  const controller=new AbortController();analysisController=controller;const requestRoute=route;const question=$('question').value.trim();const imageDataUrl=photo.dataUrl;
  currentResult=null;$('input-error').hidden=true;resultState('loading');refreshAnalyze();
  try{const result=await analyzePhoto({imageDataUrl,assistant:requestRoute,question,settings,signal:controller.signal});if(controller.signal.aborted||route!==requestRoute)return;currentResult={id:crypto.randomUUID(),assistant:requestRoute,question,text:result.text,model:result.model,date:new Date().toISOString()};$('suggestion-text').textContent=result.text;$('result-model-name').textContent=`A suggestion from ${result.model}`;$('save-suggestion').disabled=false;$('save-suggestion').innerHTML=icon('bookmark')+'Save suggestion';verifiedSettings=settingsFingerprint(settings);updateStatus(true);resultState('content');}
  catch(error){if(controller.signal.aborted||route!==requestRoute)return;verifiedSettings='';updateStatus(false);$('result-error-message').textContent=error.message||'Your local model could not be reached. Check the connection in Settings.';resultState('error');}
  finally{if(analysisController===controller){analysisController=null;refreshAnalyze();}}
});
$('cancel-analysis').addEventListener('click',()=>{cancelAnalysis();showToast('Request cancelled.');});
$('save-suggestion').addEventListener('click',()=>{if(!currentResult)return;const entries=readHistory();if(entries.some(entry=>entry.id===currentResult.id))return;try{localStorage.setItem('hearth.suggestions.v1',JSON.stringify([currentResult,...entries].slice(0,30)));$('save-suggestion').disabled=true;$('save-suggestion').innerHTML=icon('check-circle')+'Saved';updateSavedCount();showToast('Saved in this browser. Your photo is not stored.');}catch{showToast('Your browser could not save this suggestion. Copy it instead.');}});
$('copy-suggestion').addEventListener('click',async()=>{if(!currentResult)return;try{await navigator.clipboard.writeText(currentResult.text);showToast('Suggestion copied.');}catch{showToast('Select the suggestion text to copy it.');}});
function renderHistory(){const list=$('saved-list');list.replaceChildren();const entries=readHistory();if(!entries.length){const empty=document.createElement('div');empty.className='saved-empty';empty.innerHTML=`<span>${icon('bookmark')}</span><h2>A good idea is worth keeping.</h2><p>Save a suggestion from any assistant and find it here whenever you need it.</p><a class="button primary" href="#home">Explore your assistants</a>`;list.append(empty);return;}const grid=document.createElement('div');grid.className='saved-grid';for(const entry of entries){const card=document.createElement('article');card.className='saved-card';const header=document.createElement('div');header.className='saved-card-header';const title=document.createElement('h2');title.textContent=assistants[entry.assistant].label;const remove=document.createElement('button');remove.className='icon-button';remove.setAttribute('aria-label',`Delete saved ${assistants[entry.assistant].label.toLowerCase()} suggestion`);remove.innerHTML=icon('trash');remove.addEventListener('click',()=>{try{localStorage.setItem('hearth.suggestions.v1',JSON.stringify(readHistory().filter(v=>v.id!==entry.id)));updateSavedCount();renderHistory();showToast('Suggestion removed.');}catch{showToast('This suggestion could not be removed. Check browser storage.');}});header.append(title,remove);const date=document.createElement('time');date.dateTime=entry.date;const dateValue=new Date(entry.date);date.textContent=Number.isNaN(dateValue.getTime())?'Saved suggestion':new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(dateValue);card.append(header,date);if(entry.question){const q=document.createElement('p');q.className='saved-question';q.textContent=entry.question;card.append(q);}const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Read suggestion';const body=document.createElement('div');body.className='suggestion-text';body.textContent=entry.text;details.append(summary,body);card.append(details);const meta=document.createElement('div');meta.className='saved-meta';meta.textContent=`${entry.model} · Stored in this browser · Photo not saved`;card.append(meta);grid.append(card);}list.append(grid);}

function getSettingsForm(){return{provider:$('provider').value,endpoint:$('endpoint').value.trim(),model:$('model').value.trim(),apiKey:$('api-key').value.trim(),useProxy:local&&$('use-proxy').checked};}
function providerHelp(){const ollama=$('provider').value==='ollama';$('api-key-field').hidden=ollama;$('setup-title').textContent=ollama?'First time with Ollama?':'Using LM Studio?';$('setup-copy').replaceChildren();if(ollama){$('setup-copy').append('Install Ollama, then run ');const pull=document.createElement('code');pull.textContent='ollama pull qwen2.5vl:3b';const serve=document.createElement('code');serve.textContent='ollama serve';const start=document.createElement('code');start.textContent='npm start';$('setup-copy').append(pull,' and ',serve,'. Start Hearth locally with ',start,' for the easiest connection.');}else{$('setup-copy').textContent='Load a vision-capable model in LM Studio and start its local server. Copy the exact model ID and server address (usually http://localhost:1234). Use a model that supports image inputs.';}}
function openSettings(){if(analysisController){showToast('Finish or cancel the current request before changing models.');return;}$('provider').value=settings.provider;$('endpoint').value=settings.endpoint;$('model').value=settings.model;$('api-key').value=settings.apiKey;$('use-proxy').checked=settings.useProxy;$('proxy-field').hidden=!local;$('hosted-help').hidden=local;$('connection-result').hidden=true;providerHelp();$('settings-dialog').showModal();}
['settings-nav','connection-card','privacy-settings','result-settings'].forEach(id=>$(id).addEventListener('click',openSettings));
$('provider').addEventListener('change',()=>{if($('provider').value==='openai'){$('endpoint').value='http://localhost:1234';$('model').value='';$('model').placeholder='Exact model ID from LM Studio';}else{$('endpoint').value='http://localhost:11434';$('model').value='qwen2.5vl:3b';$('model').placeholder='qwen2.5vl:3b';}providerHelp();$('connection-result').hidden=true;});
$('test-connection').addEventListener('click',async()=>{if(!$('settings-form').reportValidity())return;connectionController?.abort();const controller=new AbortController();connectionController=controller;const candidate=getSettingsForm();$('test-connection').disabled=true;$('test-connection').textContent='Connecting…';$('connection-result').hidden=false;$('connection-result').className='inline-message';$('connection-result').textContent='Looking for your local model…';try{const result=await testConnection(candidate,{signal:controller.signal});if(controller.signal.aborted)return;verifiedSettings=settingsFingerprint(candidate);$('connection-result').textContent=`Connection ready. ${result.model} is available. Save settings to use it.`;if(settingsFingerprint(candidate)===settingsFingerprint(settings))updateStatus(true);}catch(error){if(controller.signal.aborted)return;$('connection-result').className='inline-message error';$('connection-result').textContent=error.message;if(verifiedSettings===settingsFingerprint(candidate))verifiedSettings='';if(settingsFingerprint(candidate)===settingsFingerprint(settings))updateStatus(false);}finally{if(connectionController===controller){connectionController=null;$('test-connection').disabled=false;$('test-connection').innerHTML=icon('plug')+'Test connection';}}});
$('settings-form').addEventListener('submit',event=>{event.preventDefault();settings=saveSettings(getSettingsForm());updateStatus(verifiedSettings===settingsFingerprint(settings));$('settings-dialog').close();showToast('Model settings saved.');});
$('settings-form').addEventListener('input',()=>{connectionController?.abort();connectionController=null;$('test-connection').disabled=false;$('test-connection').innerHTML=icon('plug')+'Test connection';$('connection-result').hidden=true;});
$('settings-dialog').addEventListener('close',()=>{connectionController?.abort();connectionController=null;$('test-connection').disabled=false;$('test-connection').innerHTML=icon('plug')+'Test connection';$('api-key').value='';});
document.querySelectorAll('.close-dialog').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog){const bounds=dialog.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();}}));
$('help-button').addEventListener('click',()=>$('help-dialog').showModal());
$('help-connect').addEventListener('click',()=>{$('help-dialog').close();openSettings();});
$('hero-start').addEventListener('click',()=>{$('assistants-heading').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});document.querySelector('.card-button').focus({preventScroll:true});});
const mobileQuery=matchMedia('(max-width:760px)');
function syncNavigation(){document.querySelector('.sidebar').inert=mobileQuery.matches&&!document.querySelector('.sidebar').classList.contains('open');}
mobileQuery.addEventListener('change',syncNavigation);
$('menu-button').addEventListener('click',()=>{const open=document.querySelector('.sidebar').classList.toggle('open');$('menu-button').setAttribute('aria-expanded',String(open));syncNavigation();});
document.addEventListener('click',event=>{if(!event.target.closest('.sidebar')&&!event.target.closest('#menu-button')){document.querySelector('.sidebar').classList.remove('open');$('menu-button').setAttribute('aria-expanded','false');syncNavigation();}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){document.querySelector('.sidebar').classList.remove('open');$('menu-button').setAttribute('aria-expanded','false');syncNavigation();}});
$('today').textContent=new Intl.DateTimeFormat(undefined,{month:'long',day:'numeric'}).format(new Date());
window.addEventListener('hashchange',navigate);updateSavedCount();updateStatus();navigate();
