"""Actual frontend in Chromium, intercepted API responses; no live database."""
from pathlib import Path
from urllib.parse import urlparse
from io import BytesIO
import mimetypes, json, os
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]; web=root/'Frontend'
project={'project_id':101,'title':'Eye Disease Classification','research_area':'Medical AI','summary':'Collaborative research on retinal image classification.','project_status':'active','project_role':'owner','owner_id':1,'member_count':3}
people=[{'user_id':1,'full_name':'Alex Hasan','email':'alex@example.com','project_role':'owner','has_avatar':True,'avatar_revision':'a1'}, {'user_id':2,'full_name':'Samira Chowdhury','email':'samira@example.com','project_role':'supervisor','has_avatar':True,'avatar_revision':'b1'}, {'user_id':3,'full_name':'Farhan Noor','email':'farhan@example.com','project_role':'member','has_avatar':False}]
messages=[{'message_id':1,'sender_id':2,'sender_name':people[1]['full_name'],'message_text':'I have reviewed the latest results. Please update the evaluation table before our next meeting.','created_at':'2026-11-26T15:00:00Z'}, {'message_id':2,'sender_id':1,'sender_name':people[0]['full_name'],'message_text':'Thanks! I will consolidate the results and share the updated file in the Library.','created_at':'2026-11-27T10:00:00Z'}, {'message_id':3,'sender_id':3,'sender_name':people[2]['full_name'],'message_text':'The dataset audit is complete. @[Alex Hasan](1), please review the final summary.','created_at':'2026-11-27T10:15:00Z'}]
notice={'notification_id':1,'project_id':101,'project_title':project['title'],'notification_text':'You were mentioned in a team discussion.','is_read':0,'created_at':'2026-11-27T10:15:00Z'}
posted=[]
def png(color):
 im=Image.new('RGB',(80,80),color);d=ImageDraw.Draw(im);d.ellipse((26,12,54,40),fill='#f1ddd1');d.ellipse((12,43,68,98),fill='#f1ddd1');b=BytesIO();im.save(b,format='PNG');return b.getvalue()
photos={1:png('#346b78'),2:png('#43618b'),3:png('#1e8a79')}
import base64
mock = json.dumps({'project':project,'people':people,'messages':messages,'notice':notice,'photos':{str(k):base64.b64encode(v).decode() for k,v in photos.items()}})
mock_js = r"""
window.mock=MOCK; window.posted=[];
async function api(path, opts={}) {
 const {project,people,messages,notice}=window.mock;
 if(path==='/auth/me')return {user:people[0]};
 if(path==='/projects')return {projects:[project]};
 if(path==='/invitations')return {invitations:window.mock.invitations||[]};
 if(path==='/team/mine')return {requests:[]};
 if(path==='/profile' && opts.method==='DELETE')throw Error('Incorrect current password.');
 if(path==='/profile')return {profile:people[0]};
 if(path==='/profile/items')return {items:[]};
 if(path==='/invitations/501/respond'){window.mock.invitations=[];return {ok:true};}
 if(path==='/tasks/mine')return {tasks:[]};
 if(path==='/dashboard')return {research:[{project_id:101,total_tasks:0,completed_tasks:0,open_tasks:0}],notifications:[notice],unread_count:notice.is_read?0:1,unread_by_project:[],activity:[]};
 if(path==='/planning')return {events:[]};
 if(path==='/projects/101')return {project};
 if(path==='/projects/101/members')return {members:structuredClone(people)};
 if(path==='/tasks/101')return {tasks:[]};
 if(path==='/library/101')return {files:[],papers:[]};
 if(path==='/planning/101/meetings')return {meetings:[]};
 if(path==='/team/101')return {access:null,requests:[]};
 if(path==='/messages/101' && opts.method==='POST'){window.posted.push(opts.body);messages.push({message_id:messages.length+1,sender_id:1,sender_name:people[0].full_name,created_at:'2026-11-27T10:30:00Z',...opts.body});return {message_id:messages.length};}
 if(path==='/messages/101')return {messages:structuredClone(messages)};
 if(path.startsWith('/profile/team/'))return {profile:people.find(x=>String(x.user_id)===path.split('/').at(-1)),items:[]};
 if(path.startsWith('/dashboard/notifications?'))return {notifications:[notice],unread_count:notice.is_read?0:1,unread_by_project:[],next_offset:1,has_more:false};
 if(path==='/dashboard/notifications/1/read'){notice.is_read=1;return {ok:true};}
 throw Error('Unhandled '+path);
}
"""
api=(root/'Shared/Utilities/api.js').read_text();api=api[api.index('export function escapeHtml'):]
mock_module='const MOCK='+mock+';export const apiUrl=path=>"/api"+path;'+mock_js.replace('async function api(', 'export async function api(')+api

# Offline module graph: use import maps and real modular JS. The only replacements
# are public import URLs (mapped to data modules) and mocked protected photo sources.
import re
html=(web/'app.html').read_text()
def public_file(url):
    if url.startswith('/feature/'):
        _,_,module,rel=url.split('/',3);return root/'Modules'/module/'Frontend'/rel
    if url.startswith('/shared/'):return root/'Shared'/('Components' if url=='/shared/ui.js' else 'Workspace')/url[len('/shared/'):]
    if url.endswith('.css'):return root/'Shared/Styles'/url.lstrip('/')
    if url=='/js/api.js':return root/'Shared/Utilities/api.js'
    return web/url.lstrip('/')
html=re.sub(r'<link rel="stylesheet" href="([^"]+)"\s*/>',lambda m:'<style>'+public_file(m[1]).read_text()+'</style>',html)
for f in (root/'Shared/Assets').glob('*.png'):
    html=html.replace('/assets/'+f.name,'data:image/png;base64,'+base64.b64encode(f.read_bytes()).decode())
module_sources={'/js/api.js':mock_module,'/js/app.js':(web/'js/app.js').read_text()}
for feature in (root/'Modules').iterdir():
    for file in (feature/'Frontend').glob('*.js'):
        if file.name=='auth.js':continue
        module_sources[f'/feature/{feature.name}/{file.name}']=file.read_text()
for folder in ['Components','Workspace']:
    for file in (root/'Shared'/folder).glob('*.js'):module_sources['/shared/'+file.name]=file.read_text()
url="${apiUrl(`/profile/team/${encodeURIComponent(state.projectId)}/${encodeURIComponent(m.user_id)}/avatar?v=${encodeURIComponent(m.avatar_revision||'1')}`)}"
for key,source in list(module_sources.items()):
    source=source.replace("src=\"${apiUrl('/profile/avatar?v='+state.avatarVersion)}\"",'src="data:image/png;base64,${window.mock.photos[1]}"')
    source=source.replace('src="'+url+'"','data-photo-url="'+url+'" src="data:image/png;base64,${window.mock.photos[m.user_id]}"')
    source=re.sub(r"(from\s+['\"])(/[^'\"]+)(['\"])",lambda m:m[1]+'rb:'+m[2]+m[3],source)
    module_sources[key]=source
imports={'rb:'+key:'data:text/javascript;base64,'+base64.b64encode(value.encode()).decode() for key,value in module_sources.items()}
html=html.replace('<script type="module" src="/js/app.js"></script>','<script type="importmap">'+json.dumps({'imports':imports})+'</script><script type="module">import "rb:/js/app.js";</script>')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or __import__('shutil').which('chromium') or __import__('shutil').which('chromium-browser'),args=['--no-sandbox']);page=browser.new_page(viewport={'width':1440,'height':980});errors=[]
 page.on('pageerror',lambda err:errors.append(str(err)))
 page.evaluate('''const orig=window.setInterval;window.setInterval=(fn,ms,...args)=>orig(fn,ms===12000?1000:ms,...args);''')
 page.set_content(html,wait_until='load');page.wait_for_selector('.home-metric');page.locator('.nav-list [data-action="nav-projects"]').click();page.locator('.rb-project-open').click();page.locator('[data-tab="discussion"]').click()
 assert page.locator('.rb-chat-details').count()==0
 assert page.locator('.rb45-compose-hint,[data-action="start-mention"]').count()==0
 assert page.evaluate("getComputedStyle(document.querySelector('#chatInput')).resize")== 'none'
 assert page.evaluate("Math.abs(document.querySelector('.rb-chat-window').getBoundingClientRect().width-document.querySelector('.rb46-discussion').getBoundingClientRect().width)<1")
 assert page.locator('.rb-chat-row:not(.own) img').count()==1
 page.wait_for_function("document.querySelector('.rb-chat-row img').naturalWidth>0")
 assert page.locator('.rb45-chat-date').count()==2
 assert page.locator('.rb45-mention.is-me').inner_text()=='@Alex Hasan'
 page.locator('.rb45-avatar-button').first.click();page.wait_for_selector('dialog[open]');page.locator('dialog [data-action="close-dialog"]').first.click()
 chat=page.locator('#chatInput');chat.fill('Draft for tomorrow');page.evaluate("window.mock.people[1].avatar_revision='b2';window.mock.people[2].has_avatar=true;window.mock.people[2].avatar_revision='c1'")
 page.wait_for_function("document.querySelector('.rb-chat-row img').dataset.photoUrl.includes('b2') && document.querySelectorAll('.rb-chat-row img').length===2")
 assert chat.input_value()=='Draft for tomorrow'
 chat.fill('Please review @Sam');page.locator('#mentionOptions [role=option]').wait_for();assert page.locator('#mentionOptions [role=option]').count()==1
 if os.environ.get('RB46_PICKER'):page.screenshot(path=os.environ['RB46_PICKER'],full_page=True)
 chat.press('Enter');assert chat.input_value()=='Please review @Samira Chowdhury '
 assert page.locator('#chatHighlight mark').inner_text()=='@Samira Chowdhury'
 assert page.evaluate("getComputedStyle(document.querySelector('#chatInput')).color")=='rgba(0, 0, 0, 0)'
 assert page.locator('#chatHighlight').is_visible()
 chat.fill('Please review @Samira Chowdhur');assert page.locator('#chatHighlight').is_hidden()
 chat.fill('Please review @Samira Chowdhury ');assert page.locator('#chatHighlight mark').inner_text()=='@Samira Chowdhury'
 chat.press('End');chat.type('and @Far');page.locator('#mentionOptions [role=option]').wait_for();chat.press('Enter');assert page.locator('#chatHighlight mark').count()==2
 chat.fill('Please review @Samira Chowdhury ')
 chat.press('End');chat.type('the draft.');assert page.locator('#chatHighlight mark').count()==1
 if os.environ.get('RB46_PREVIEW'):page.screenshot(path=os.environ['RB46_PREVIEW'],full_page=True)
 chat.fill('<img src=x onerror=alert(1)> @Samira Chowdhury ');assert page.locator('#chatHighlight img').count()==0;assert '<img src=x' in page.locator('#chatHighlight').inner_text()
 chat.fill('Please review @Samira Chowdhury ')
 chat.press('End');chat.type('the draft.');chat.press('Enter');page.wait_for_function("document.querySelectorAll('.rb-chat-row').length===4")
 assert page.evaluate('window.posted.at(-1).message_text')=='Please review @[Samira Chowdhury](2) the draft.'
 assert chat.input_value()==''
 assert page.locator('#chatHighlight').is_hidden()
 assert page.locator('#chatInput').evaluate('(el)=>el.clientHeight')==44
 assert page.locator('.rb-chat-row').last.locator('.rb45-mention').inner_text()=='@Samira Chowdhury'
 page.locator('[data-action="show-notifications"]').click();page.locator('#notificationPopoverBody [data-action="open-notification"]').click();page.wait_for_selector('#chatInput')
 assert page.evaluate('window.mock.notice.is_read')==1
 chat.fill('@Far');page.wait_for_selector('#mentionOptions:not([hidden])');chat.press('Escape');assert page.locator('#mentionOptions').is_hidden()
 chat.fill('Line one');chat.press('Shift+Enter');chat.type('Line two');assert '\n' in chat.input_value();assert chat.evaluate('(el)=>el.clientHeight')>44
 chat.fill('Long line\n'*25);assert chat.evaluate('(el)=>el.clientHeight')<=120
 chat.fill('');page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(200)
 assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1')
 assert page.locator('.rb-chat-details').count()==0;assert page.locator('#chatInput').is_visible();assert not errors,errors
 chat.fill('Please review this long line with another word @Sam');page.locator('#mentionOptions [role=option]').wait_for();chat.press('Enter');assert page.locator('#chatHighlight mark').inner_text()=='@Samira Chowdhury'
 chat.fill(('Long line\n'*20)+'@Samira Chowdhury ');chat.evaluate('(el)=>{el.scrollTop=el.scrollHeight;el.dispatchEvent(new Event("scroll"))}');assert page.evaluate("Math.abs(document.querySelector('#chatHighlight').scrollTop-document.querySelector('#chatInput').scrollTop)<=2")
 chat.fill('');assert page.locator('#chatHighlight').is_hidden()
 if os.environ.get('RB46_MOBILE'):page.screenshot(path=os.environ['RB46_MOBILE'],full_page=True)
 # Cross-module navigation and button dispatch after the existing discussion checks.
 page.set_viewport_size({'width':1440,'height':980})
 for tab,selector in [('overview','.rb-balanced-overview'),('tasks','#taskCategoryFilter'),('library','.rb-folder-grid'),('meetings','.rb-planning-head'),('team','.rb35-team-management')]:
  page.locator('[data-tab="'+tab+'"]').click();page.wait_for_selector(selector)
 page.locator('[data-action="invite-member"]').click();page.wait_for_selector('dialog[open] input[name="email"]');page.locator('dialog [data-action="close-dialog"]').first.click()
 page.locator('[data-tab="tasks"]').click();page.locator('[data-action="new-task"]').click();page.wait_for_selector('dialog[open] input[name="title"]');page.locator('dialog [data-action="close-dialog"]').first.click()
 page.locator('[data-tab="library"]').click();page.locator('[data-action="library-filter"]').first.click();page.wait_for_selector('#librarySearch');page.locator('#librarySearch').fill('sample');page.locator('[data-action="library-root"]').click();page.wait_for_selector('.rb-folder-grid')
 page.locator('[data-tab="meetings"]').click();page.locator('[data-action="new-meeting"]').click();page.wait_for_selector('dialog[open] input[name="scheduled_at"]');page.locator('dialog [data-action="close-dialog"]').first.click()
 page.evaluate("window.mock.invitations=[{invitation_id:501,project_title:'Another study',invited_by:'Test supervisor',invited_role:'member'}]")
 page.locator('[data-action="nav-invites"]').click();page.locator('[data-action="invite-accept"]').click();page.wait_for_selector('text=No pending invitations')
 page.locator('[data-action="nav-tasks"]').click();page.wait_for_selector('#myTaskFilter');page.locator('#myTaskFilter').select_option('approved')
 page.locator('[data-action="nav-profile"]').click();page.wait_for_selector('[data-action="delete-profile"]');page.locator('[data-action="delete-profile"]').click();page.locator('#deleteProfilePassword').fill('wrong password');page.locator('#deleteProfileConfirm').fill('DELETE');page.locator('#deleteProfileForm button[type="submit"]').click();page.wait_for_selector('#deleteProfileForm [role="alert"]:not([hidden])');assert 'Incorrect current password' in page.locator('#deleteProfileForm [role="alert"]').inner_text();page.locator('dialog [data-action="close-dialog"]').first.click()
 page.locator('[data-action="edit-profile"]').click();page.wait_for_selector('#profileInfoForm');page.locator('#profileEmail').fill('changed@example.com');assert page.locator('#profileEmailCheck').is_visible();page.locator('#profileEmail').fill('alex@example.com');assert page.locator('#profileEmailCheck').is_hidden()
 page.locator('[data-action="nav-home"]').click();page.wait_for_selector('.home-metric');assert not errors,errors
 print('PASS: all workspace panels, feature action dispatch, invitation acceptance, task/meeting dialogs, library navigation, profile editing and deletion confirmation. Mock API only.')
 browser.close()
print('PASS: full-width chat, removed redundant controls, native auto-growing non-resizable composer, confirmed mention highlights and removal, multiple mentions, avatar/profile and notification regression, multiline input and mobile width. Mock API only.')
