function cameraHelp(e){
 const browser='Open this link directly in Safari or Chrome, outside any messaging or social app.';
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)return browser+' Use https://ericfarewell.com/practicecourt/.';
 if(e?.name==='NotAllowedError'||e?.name==='SecurityError')return 'Camera access is blocked. '+browser+' In the address bar, open site settings, allow Camera and reload. Also check your device’s camera permission for this browser.';
 if(e?.name==='NotFoundError'||e?.name==='OverconstrainedError')return 'No usable camera found. Connect a camera or try another device.';
 if(e?.name==='NotReadableError'||e?.name==='AbortError')return 'Camera is busy or disconnected. Close video calls and other camera apps, then try again.';
 return 'No live picture. '+browser+' Check camera permissions and try again.';
}
async function openPracticeCamera(facing){
 const config={video:{facingMode:{ideal:facing},width:{ideal:640},height:{ideal:480}},audio:false};
 if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera API unavailable');
 try{return await navigator.mediaDevices.getUserMedia(config)}
 catch(e){if(!['OverconstrainedError','NotFoundError'].includes(e.name))throw e;return navigator.mediaDevices.getUserMedia({video:true,audio:false})}
}
