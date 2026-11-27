import { api } from './api.js';
const form = document.querySelector('#authForm');
const error = document.querySelector('#formError');
const modeButton = document.querySelector('#switchMode');
let registering = false;
import { resizeAvatar } from './avatar.js';
let imageData='';
const photo=document.querySelector('#signupPhoto');
photo.addEventListener('change',async()=>{imageData='';const preview=document.querySelector('#signupPreview');preview.hidden=true;try{if(photo.files[0]){imageData=await resizeAvatar(photo.files[0]);preview.src=imageData;preview.hidden=false;}}catch(err){photo.value='';error.textContent=err.message;error.hidden=false;}});
function updateMode() {
  document.querySelector('#authTitle').textContent = registering ? 'Create your account' : 'Sign in';
  document.querySelector('#authHelp').textContent = registering ? 'Start collaborating on your research.' : 'Continue to your research workspace.';
  document.querySelector('#submitBtn').textContent = registering ? 'Create account' : 'Sign in';
  document.querySelector('#switchText').textContent = registering ? 'Already have an account?' : 'New to ResearchBridge?';
  modeButton.textContent = registering ? 'Sign in' : 'Create account';
  document.querySelector('#nameField').hidden = !registering;
  document.querySelector('#fullName').required = registering;
  document.querySelector('#password').autocomplete = registering ? 'new-password' : 'current-password';
  document.querySelector('#registrationDetails').hidden=!registering;
  for(const el of document.querySelectorAll('#registrationDetails input')){el.required=registering;el.disabled=!registering;}
  error.hidden = true;
}
modeButton.addEventListener('click', () => { registering=!registering; updateMode(); });
form.addEventListener('submit', async event => {
  event.preventDefault(); error.hidden = true;
  const button = document.querySelector('#submitBtn'); button.disabled = true;
  const values = Object.fromEntries(new FormData(form));
  try {
    if(registering){if(!imageData)throw new Error('Choose a valid profile photo.');values.image_data=imageData;}
    await api(registering ? '/auth/register' : '/auth/login', { method:'POST', body: values });
    location.replace('/app');
  } catch (failure) { error.textContent = failure.message; error.hidden = false; }
  finally { button.disabled = false; }
});
updateMode();
api('/auth/me').then(() => location.replace('/app')).catch(() => {});
