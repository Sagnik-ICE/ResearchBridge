// ResearchBridge — workspaceState.
// Feature view, interactions, or shared workspace helpers.


const state = {
  teamAccess:null, joinRequests:[], myRequests:[], profileItems:[], editingProfile:false, taskFilter:'all', user: null, projects: [], invitations: [], mine: [], dashboard: { research: [], notifications: [], unread_count: 0, unread_by_project: [], activity: [] }, homeFilter: 'all',
  view: 'home', profile: null, avatarVersion: 1, projectId: null, project: null, members: [], tasks: [], messages: [], files: [], libraryTotals: null, libraryCategory: null, libraryQuery: '', planning: { meetings: [] }, planningError: null, planningEvents: [], taskCategory: 'all', meetingFilter: 'upcoming', tab: 'overview'
};

const main = document.querySelector('#mainContent');

const dialog = document.querySelector('#appDialog');

const toast = document.querySelector('#toast');

const canManage = () => ['owner','supervisor','lead'].includes(state.project?.project_role);

const isOwner = () => state.project?.project_role === 'owner';

const active = () => state.project?.project_status === 'active';

const projectUrl = suffix => `/projects/${state.projectId}${suffix}`;

const tasksUrl = suffix => `/tasks/${state.projectId}${suffix}`;

const messagesUrl = suffix => `/messages/${state.projectId}${suffix}`;

const libraryUrl = suffix => `/library/${state.projectId}${suffix}`;

const planningUrl = suffix => `/planning/${state.projectId}${suffix}`;

export { state, main, dialog, toast, canManage, isOwner, active, projectUrl, tasksUrl, messagesUrl, libraryUrl, planningUrl };
