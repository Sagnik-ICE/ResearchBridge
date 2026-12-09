// Offline unit tests: synthetic public data only. No external API request or database.
import assert from 'node:assert/strict';
import {generateReply,searchPapers} from '../Modules/AI_Assistant/Backend/providers.js';
const reply=data=>({ok:true,json:async()=>data});
const options={key:'mock-key',model:'gemini-3.5-flash-lite'};
const mock=async(url,opts)=>{
  assert.match(String(url),/^https:\/\/generativelanguage.googleapis.com\/v1beta\/models\/[a-z0-9.-]+:generateContent$/);
  assert.equal(opts.headers['x-goog-api-key'],'mock-key');assert.equal(opts.redirect,'error');
  const b=JSON.parse(opts.body);assert.equal(b.contents.at(-1).parts[0].text,'Public question');assert.equal(b.contents[1].role,'model');
  return reply({candidates:[{content:{parts:[{thought:true,text:'hidden'},{text:'Public answer'}]}}]});
};
assert.equal(await generateReply('Public question',[{role:'user',text:'Previous'},{role:'assistant',text:'Response'}],{...options,fetcher:mock}),'Public answer');
console.log('PASS | Gemini request, conversation roles, hidden thought filtering');
await assert.rejects(generateReply('Public question',[],{...options,key:'',fetcher:()=>{throw Error('must not call');}}),{status:503});
await assert.rejects(generateReply('Public question',[],{...options,fetcher:async()=>({ok:false,status:429})}),{status:429});
await assert.rejects(generateReply('Public question',[],{...options,fetcher:async()=>reply({})}),{status:502});
await assert.rejects(generateReply('Public question',[],{...options,fetcher:async()=>{throw Error('secret mock-key');}}),e=>e.status===503&&!e.message.includes('mock-key'));
console.log('PASS | Missing key, quota, malformed output and sanitized network failure');
const papers=await searchPapers('public topic',{key:'mock-openalex',fetcher:async(u,opts)=>{
  assert.equal(u.hostname,'api.openalex.org');assert.equal(u.searchParams.get('search'),'public topic');assert.equal(u.searchParams.get('api_key'),'mock-openalex');assert.equal(opts.redirect,'error');
  return reply({results:[{id:'https://openalex.org/W1',display_name:'Paper',publication_year:2025,doi:'https://doi.org/10.1234/test'},{id:'https://openalex.org/W1',display_name:'Duplicate'},{id:'javascript:alert(1)',display_name:'Unsafe'},{id:'https://openalex.org/W2',display_name:'Other',doi:'https://not-doi.invalid/10.1234/test'}]});
}});
assert.equal(papers.length,2);assert.equal(papers[0].doi,'https://doi.org/10.1234/test');assert.equal(papers[1].doi,null);
assert.deepEqual(await searchPapers('none',{key:'mock',fetcher:async()=>reply({results:[]})}),[]);
console.log('PASS | Actual publication metadata mapping, deduplication, safe links and empty results');
