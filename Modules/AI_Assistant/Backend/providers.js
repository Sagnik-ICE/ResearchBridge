// ResearchBridge AI prototype. Only explicitly supplied public text is sent to providers.
export class AIError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
async function requestJson(url, options, fetcher) {
  let response;
  try { response=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(25000)}); }
  catch { throw new AIError(503,'The external service is unavailable or timed out.'); }
  if(!response.ok) throw new AIError(response.status===429?429:503,response.status===429?'Provider quota reached. Try again later.':'External service rejected the request. Check the server configuration.');
  try {return await response.json();}catch{throw new AIError(502,'Invalid provider response.');}
}
export async function generateReply(prompt, history, {key,model,fetcher=fetch}) {
  if(!key || !/^[a-zA-Z0-9._-]+$/.test(model))throw new AIError(503,'Gemini is not configured.');
  const data=await requestJson(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
    method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify({systemInstruction:{parts:[{text:'You are a research assistant. Explain methods, help plan research and analyze supplied public text. Do not invent citations or claim to browse the internet. Direct users to the separate paper search for real publication records. State uncertainty.'}]},contents:[...history.map(t=>({role:t.role==='assistant'?'model':'user',parts:[{text:t.text}]})),{role:'user',parts:[{text:prompt}]}],generationConfig:{maxOutputTokens:1024}})
  },fetcher);
  const parts=data?.candidates?.[0]?.content?.parts;
  const answer=Array.isArray(parts)?parts.filter(p=>p&&p.thought!==true&&typeof p.text==='string').map(p=>p.text).join('').trim():'';
  if(!answer)throw new AIError(502,'No usable answer was returned.');
  return answer.slice(0,12000);
}
export async function searchPapers(query,{key,fetcher=fetch}) {
  if(!key)throw new AIError(503,'OpenAlex is not configured.');
  const url=new URL('https://api.openalex.org/works');
  url.searchParams.set('search',query);url.searchParams.set('per_page','8');
  url.searchParams.set('select','id,doi,display_name,publication_year');url.searchParams.set('api_key',key);
  const data=await requestJson(url,{},fetcher);
  if(!Array.isArray(data?.results))throw new AIError(502,'Invalid publication search response.');
  const seen=new Set();return data.results.slice(0,8).flatMap(p=>{
    if(!p||typeof p.display_name!=='string'||typeof p.id!=='string'||!/^https:\/\/openalex\.org\/W\d+$/.test(p.id)||seen.has(p.id))return [];
    seen.add(p.id);
    let doi=null;try{const d=new URL(p.doi);if(d.origin==='https://doi.org'&&d.pathname.startsWith('/10.'))doi=d.href;}catch{}
    return [{title:p.display_name.slice(0,500),year:Number.isInteger(p.publication_year)?p.publication_year:null,doi,source:p.id}];
  });
}
