// ResearchBridge workspace entry point. Feature logic lives in Modules/*/Frontend.
import { registerInvitationPolling, registerInvitationVisibility } from '/feature/Invitations/invitationsPanel.js';
import { bootstrap } from '/shared/workspace.js';
import { registerProfileForms, registerProfileChanges } from '/feature/Profile/profilePanel.js';
import { registerMessageSubmit, registerDiscussionPolling, registerDiscussionKeyboard, registerMentionOutsideClick, registerAvatarErrors, registerMentionScroll, registerComposerResize, registerComposerComposition } from '/feature/Discussion/discussionPanel.js';
import { registerActionClicks, registerWorkspaceInput, registerWorkspaceFilters, registerEscapeKey, registerSearchInput, registerSearchFocus, registerSearchOutsideClick, registerMenuOutsideClick, registerMenuEscape } from '/shared/workspaceEvents.js';

// Preserve the original startup and event registration order.
registerActionClicks();
registerProfileForms();
registerWorkspaceInput();
registerProfileChanges();
registerMessageSubmit();
registerWorkspaceFilters();
registerEscapeKey();
registerSearchInput();
registerSearchFocus();
registerSearchOutsideClick();
bootstrap();
registerDiscussionPolling();
registerDiscussionKeyboard();
registerMentionOutsideClick();
registerAvatarErrors();
registerMenuOutsideClick();
registerMenuEscape();
registerMentionScroll();
registerComposerResize();
registerComposerComposition();
registerInvitationPolling();
registerInvitationVisibility();
