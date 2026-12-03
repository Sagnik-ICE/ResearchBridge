# ResearchBridge feature modules — R5

Each feature has a private `Backend/` folder and public `Frontend/` folder. `Core/Server/server.js` serves only the explicitly allowed feature Frontend directories, shared public helpers and the existing frontend shell. Backend source and credentials remain private. Existing API paths are unchanged. The feature HTML is generated inside the view functions; the sign-in page is a separate HTML file.

- `Authentication/Backend/`: authRoutes.js
- `Dashboard/Backend/`: dashboardRoutes.js
- `Profile/Backend/`: accountDeletion.js, accountDeletionRoute.js, avatar.js, profileRoutes.js
- `Research_Projects/Backend/`: projectRoutes.js
- `Invitations/Backend/`: invitationsRoutes.js, legacyInvitationRoute.js, sendInvitationRoutes.js
- `Team_Management/Backend/`: projectMembershipRoutes.js, teamRoutes.js, teamRules.js
- `Task_Management/Backend/`: tasksRoutes.js
- `Research_Library/Backend/`: libraryRoutes.js
- `Discussion/Backend/`: mentions.js, messagesRoutes.js
- `Meetings/Backend/`: meetingRoutes.js
- `Progress_Tracking/Backend/`: planningRoutes.js
- `Notifications/Backend/`: announce.js, notificationRoutes.js

For the UI, open each feature’s `Frontend/` folder. Cross-feature styles are in `Shared/Styles/`; shared browser state and events are in `Shared/Workspace/`.

## Feature SQL references

| Module | Reference | Runtime query sites |
| --- | --- | ---: |
| Authentication | [SQL](Authentication/SQL/authentication_queries.sql) | 2 |
| Dashboard | [SQL](Dashboard/SQL/dashboard_queries.sql) | 5 |
| Profile | [SQL](Profile/SQL/profile_queries.sql) | 26 |
| Research_Projects | [SQL](Research_Projects/SQL/research_project_queries.sql) | 13 |
| Invitations | [SQL](Invitations/SQL/invitation_queries.sql) | 15 |
| Team_Management | [SQL](Team_Management/SQL/team_queries.sql) | 36 |
| Task_Management | [SQL](Task_Management/SQL/task_queries.sql) | 34 |
| Research_Library | [SQL](Research_Library/SQL/library_queries.sql) | 13 |
| Discussion | [SQL](Discussion/SQL/discussion_queries.sql) | 6 |
| Meetings | [SQL](Meetings/SQL/meeting_queries.sql) | 6 |
| Progress_Tracking | [SQL](Progress_Tracking/SQL/progress_queries.sql) | 20 |
| Notifications | [SQL](Notifications/SQL/notification_queries.sql) | 8 |

Read-only documentation; backend SQL remains the only runtime implementation. Shared SQL is documented in [`Core/SQL`](../Core/SQL).
