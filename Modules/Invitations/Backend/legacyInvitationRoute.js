import { fail } from '../../../Core/Middleware/shared.js';

export function registerLegacyInvitationRoute(router) {
  router.post('/:projectId/invitations', (req,res)=>fail(res,410,'Use the Team panel to send an invitation.'));
}
