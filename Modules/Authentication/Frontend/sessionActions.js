// ResearchBridge — sessionActions.
// Feature view, interactions, or shared workspace helpers.
import { api } from '/js/api.js';

async function handleAuthAction(target){
  const action=target.dataset.action;
  const idValue=target.dataset.id;
  if(action==='logout'){await api('/auth/logout',{method:'POST'});location.replace('/');return;}
}

export { handleAuthAction };
