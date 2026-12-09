import assert from 'node:assert/strict';
import { normalizeHistory } from '../Modules/AI_Assistant/Backend/historyStore.js';
const h={chats:[{id:1,title:'Public example',messages:[{role:'user',mode:'chat',text:'Question'},{role:'assistant',text:'### Answer'},{role:'papers',papers:[{title:'Example paper',year:2026,source:'https://openalex.org/W123',doi:'https://doi.org/10.1/test'}]}],busy:false,error:''}],selected:1};
assert.deepEqual(normalizeHistory(h),h);assert.deepEqual(normalizeHistory({chats:[],selected:null}),{chats:[],selected:null});
const bad=fn=>{const x=structuredClone(h);fn(x);assert.throws(()=>normalizeHistory(x));};
bad(x=>x.selected=9);bad(x=>x.chats.push(x.chats[0]));bad(x=>x.chats[0].messages[2].papers[0].source='javascript:alert(1)');bad(x=>x.chats[0].messages[2].papers[0].doi='https://evil.example/10.1/test');bad(x=>x.chats[0].messages[0].text='x'.repeat(4001));bad(x=>x.chats[0].messages=Array.from({length:60},()=>({role:'assistant',text:'x'.repeat(12000)})));bad(x=>x.chats[0].messages[0].role='admin');
console.log('PASS | History snapshot validation, limits, unique chats, selection and safe paper links');
