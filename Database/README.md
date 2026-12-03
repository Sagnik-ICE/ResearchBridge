# ResearchBridge database guide (R5)

## Canonical installation

`Table_Create/` contains the 18 original numbered table definitions in dependency order, including Build 4.8.1 account-deletion changes. `Queries/07_database_objects.sql` contains the fresh-install database views, procedure and trigger. The installation scripts are unchanged. Do not rerun setup on a live database.

| Table | Definition |
| --- | --- |
| users | [01_users.sql](Table_Create/01_users.sql) |
| research_projects | [02_research_projects.sql](Table_Create/02_research_projects.sql) |
| project_members | [03_project_members.sql](Table_Create/03_project_members.sql) |
| project_invitations | [04_project_invitations.sql](Table_Create/04_project_invitations.sql) |
| milestones | [05_milestones.sql](Table_Create/05_milestones.sql) |
| tasks | [06_tasks.sql](Table_Create/06_tasks.sql) |
| task_assignees | [07_task_assignees.sql](Table_Create/07_task_assignees.sql) |
| task_submissions | [08_task_submissions.sql](Table_Create/08_task_submissions.sql) |
| messages | [09_messages.sql](Table_Create/09_messages.sql) |
| project_files | [10_project_files.sql](Table_Create/10_project_files.sql) |
| paper_references | [11_paper_references.sql](Table_Create/11_paper_references.sql) |
| progress_updates | [12_progress_updates.sql](Table_Create/12_progress_updates.sql) |
| meetings | [13_meetings.sql](Table_Create/13_meetings.sql) |
| notifications | [14_notifications.sql](Table_Create/14_notifications.sql) |
| activity_logs | [15_activity_logs.sql](Table_Create/15_activity_logs.sql) |
| team_access | [16_team_access.sql](Table_Create/16_team_access.sql) |
| team_join_requests | [17_team_join_requests.sql](Table_Create/17_team_join_requests.sql) |
| profile_items | [18_profile_items.sql](Table_Create/18_profile_items.sql) |

## Lecture-topic queries (unchanged)

| File | Topic |
| --- | --- |
| [01_basic_queries.sql](Queries/01_basic_queries.sql) | SELECT, DISTINCT, filtering, ordering |
| [02_joins.sql](Queries/02_joins.sql) | Multiple-table joins |
| [03_aggregation.sql](Queries/03_aggregation.sql) | COUNT, SUM, AVG, GROUP BY, HAVING |
| [04_subqueries.sql](Queries/04_subqueries.sql) | Nested queries and EXISTS |
| [05_advanced_queries.sql](Queries/05_advanced_queries.sql) | Additional query patterns |
| [06_crud_practice.sql](Queries/06_crud_practice.sql) | INSERT, UPDATE, DELETE practice; use test data only |
| [07_database_objects.sql](Queries/07_database_objects.sql) | Views, GetResearchTaskSummary procedure and trg_approve_all_assignees trigger; fresh install only |

## Find queries by feature

| Feature | SQL reference |
| --- | --- |
| Authentication | [authentication_queries.sql](../Modules/Authentication/SQL/authentication_queries.sql) |
| Dashboard | [dashboard_queries.sql](../Modules/Dashboard/SQL/dashboard_queries.sql) |
| Profile | [profile_queries.sql](../Modules/Profile/SQL/profile_queries.sql) |
| Research_Projects | [research_project_queries.sql](../Modules/Research_Projects/SQL/research_project_queries.sql) |
| Invitations | [invitation_queries.sql](../Modules/Invitations/SQL/invitation_queries.sql) |
| Team_Management | [team_queries.sql](../Modules/Team_Management/SQL/team_queries.sql) |
| Task_Management | [task_queries.sql](../Modules/Task_Management/SQL/task_queries.sql) |
| Research_Library | [library_queries.sql](../Modules/Research_Library/SQL/library_queries.sql) |
| Discussion | [discussion_queries.sql](../Modules/Discussion/SQL/discussion_queries.sql) |
| Meetings | [meeting_queries.sql](../Modules/Meetings/SQL/meeting_queries.sql) |
| Progress_Tracking | [progress_queries.sql](../Modules/Progress_Tracking/SQL/progress_queries.sql) |
| Notifications | [notification_queries.sql](../Modules/Notifications/SQL/notification_queries.sql) |
| Core | [core_queries.sql](../Core/SQL/core_queries.sql) |

Feature references are commented documentation. They do not create tables, change data, or replace the runtime SQL. Source paths and line numbers correspond to the R4/R5 backend. The simple examples are teaching adaptations and are not production authorization queries. Never paste production write queries into Workbench outside the application's checks.
