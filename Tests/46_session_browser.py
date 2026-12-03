"""Browser regression of real Express authentication/routes with a synthetic DB.
No live MySQL connection, existing users, private uploads or .env are used.
Run: python Tests/46_session_browser.py (Playwright + Chromium required).
"""
import os, shutil, socket, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parent.parent
MOCK=r'''
const users=new Map();
let next=1;
const result=(rows)=>[rows];
export const db={async query(sql,params=[]){
 const q=sql.replace(/\s+/g,' ').trim();
 if(q==='SELECT 1')return result([{ok:1}]);
 if(q.startsWith('INSERT INTO users ')){
  const [full_name,email,password_hash,institution,department,academic_title]=params;
  if([...users.values()].some(u=>u.email===email))throw Object.assign(new Error('duplicate'),{code:'ER_DUP_ENTRY'});
  const user_id=next++;users.set(String(user_id),{user_id,full_name,email,password_hash,institution,department,academic_title,avatar_filename:null,account_status:'active',session_version:1});return result({insertId:user_id});
 }
 if(q.includes('FROM users WHERE email = ?'))return result([...users.values()].filter(u=>u.email===params[0]));
 if(q.includes('FROM users WHERE user_id = ?'))return result(users.has(String(params[0]))?[users.get(String(params[0]))]:[]);
 if(q.startsWith('SELECT COUNT(*) AS total FROM notifications'))return result([{total:0}]);
 if(q.startsWith('SELECT')&&(/FROM (research_projects|project_invitations|task_assignees|notifications|activity_logs|meetings|profile_items|team_join_requests)\b/.test(q)))return result([]);
 throw new Error('Unexpected mock query: '+q);
}};
'''
with tempfile.TemporaryDirectory(prefix='rb47-browser-') as temp:
    folder=Path(temp); backend=folder/'Backend';backend.mkdir()
    shutil.copytree(ROOT/'Backend/src',backend/'src')
    shutil.copytree(ROOT/'Modules',folder/'Modules')
    shutil.copytree(ROOT/'Core',folder/'Core')
    shutil.copytree(ROOT/'Backend/node_modules',backend/'node_modules')
    shutil.copy2(ROOT/'Backend/package.json',backend/'package.json')
    shutil.copytree(ROOT/'Frontend',folder/'Frontend')
    shutil.copytree(ROOT/'Shared',folder/'Shared')
    (folder/'Core/Database_Connection/db.js').write_text(MOCK,encoding='utf-8')
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    base=f'http://127.0.0.1:{port}'
    env=dict(os.environ,PORT=str(port),NODE_ENV='development',AUTH_SECRET='test-only-secret-'*5)
    log=(folder/'server.log').open('w+')
    def start():
        proc=subprocess.Popen(['node','src/server.js'],cwd=backend,env=env,stdout=log,stderr=log)
        for _ in range(100):
            if proc.poll() is not None:break
            try:
                urllib.request.urlopen(base+'/api/health',timeout=.3).close();return proc
            except OSError:time.sleep(.1)
        proc.terminate();proc.wait(timeout=5);log.seek(0);raise RuntimeError(log.read())
    proc=start()
    try:
        with sync_playwright() as p:
            executable=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or shutil.which('chromium-browser')
            browser=p.chromium.launch(headless=True,executable_path=executable,args=['--no-sandbox'])
            context=browser.new_context()
            errors=[]
            def open_page():
                page=context.new_page();page.on('pageerror',lambda err:errors.append(str(err)));page.goto(base);return page
            def register(page,name):
                page.locator('#switchMode').click()
                assert page.locator('#signupPhoto').count()==0
                page.locator('#fullName').fill(name)
                page.locator('#email').fill(name.lower()+'@example.invalid')
                page.locator('#password').fill('SafeTestPassword!123')
                page.locator('#signupInstitution').fill('Test university')
                page.locator('#signupDepartment').fill('ICE')
                page.locator('#signupPosition').fill('Researcher')
                page.locator('#submitBtn').click()
                expect(page.locator('#userName')).to_have_text(name,timeout=10000)
                expect(page.locator('.home-metric').first).to_be_visible()
            def me(page):
                return page.evaluate("""async()=>{const m=await import('/js/api.js');const r=await fetch(m.apiUrl('/auth/me'));return {status:r.status,body:await r.json(),scope:sessionStorage.getItem('rb_tab_scope_v1')}}""")
            owner=open_page();register(owner,'Owner')
            assert me(owner)['body']['user']['has_avatar'] is False
            member=open_page();register(member,'Member')
            a,b=me(owner),me(member)
            assert a['scope']!=b['scope'] and a['body']['user']['user_id']!=b['body']['user']['user_id']
            # Auth cookie is HttpOnly, scoped to its own API path, and not persistent.
            cookies=[c for c in context.cookies() if c['name']=='rb_tab_session']
            assert len(cookies)==2 and all(c['httpOnly'] and c['expires']==-1 for c in cookies)
            assert {c['path'] for c in cookies}=={'/api/tab/'+a['scope'],'/api/tab/'+b['scope']}
            member.reload();expect(member.locator('#userName')).to_have_text('Member')
            assert me(member)['scope']==b['scope']
            # Duplicate sessionStorage via window.open: Web Locks must claim a fresh scope.
            with owner.expect_popup() as popup:
                owner.evaluate("window.open('/','_blank')")
            duplicate=popup.value;expect(duplicate.locator('#authTitle')).to_have_text('Sign in')
            assert me(duplicate)['status']==401 and me(duplicate)['scope']!=a['scope']
            duplicate.close()
            member.locator('[data-action="logout"]').click();expect(member.locator('#authTitle')).to_have_text('Sign in')
            assert me(member)['status']==401 and me(owner)['body']['user']['full_name']=='Owner'
            member.locator('#email').fill('member@example.invalid');member.locator('#password').fill('SafeTestPassword!123');member.locator('#submitBtn').click()
            expect(member.locator('#userName')).to_have_text('Member');assert me(owner)['body']['user']['full_name']=='Owner'
            member.close();fresh=open_page();assert me(fresh)['status']==401;fresh.close()
            # Restart backend: sessions are no longer accepted even if cookie remains.
            proc.terminate();proc.wait(timeout=5);proc=start()
            owner.reload();expect(owner.locator('#authTitle')).to_have_text('Sign in',timeout=10000)
            assert me(owner)['status']==401
            assert not errors,errors
            browser.close()
    finally:
        proc.terminate();proc.wait(timeout=5);log.close()
print('PASS: real HTTP + Chromium, photo-free signup, independent tabs, refresh, copied-tab isolation, logout/login isolation, fresh tab after close, session-cookie scope, backend restart logout. Synthetic DB only.')
