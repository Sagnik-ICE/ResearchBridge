# Build 4.4 — Manual browser acceptance checklist

Use test accounts and a disposable research project. For simultaneous roles use normal browser + private window + separate browser profiles; do not reuse the same cookie session. Do not alter or delete real research data. Record PASS/FAIL, screenshot and exact reproduction steps if any fail. This checklist complements the automated isolated HTTP suite; none of its results is assumed.

| ID | Role / screen | Test | Expected result | Result |
|---|---|---|---|---|
| B01 | New researcher / registration | Register with and without required photo and fields | Invalid data rejected; valid account lands on overview | Pending |
| B02 | Owner / Overview | Compare team counts with actual tasks; use research filter | Statistics reflect selected research; no duplicate notifications section | Pending |
| B03 | Owner / My Research | Create and edit a disposable project | Updated title appears; no Workspace prefix; logo renders | Pending |
| B04 | Owner / Team | Add supervisor/lead by email | Both join immediately with assigned roles | Pending |
| B05 | Supervisor / Team | Add registered ordinary member; try elevated role | Ordinary membership succeeds; elevated option unavailable | Pending |
| B06 | Supervisor / Team Access | Set numeric ID and valid password; try invalid values | Invalid credentials rejected; correct settings saved | Pending |
| B07 | Requester / Invitations | Use Team ID/password | Request pending; no access before approval | Pending |
| B08 | Owner / Team | Decline, then approve a new request | Request status and access update correctly | Pending |
| B09 | Member / Team | Open teammate profile | Read-only professional profile, no private phone/security fields | Pending |
| B10 | Member / Edit Profile | Type draft biography, change photo, save | Draft survives photo update and persists after reload | Pending |
| B11 | Member / Profile | Create, edit, delete publication and achievement | Valid link required for publication; own entries update | Pending |
| B12 | Lead / Tasks | Create a two-member task and edit deadline/category | Exact date preserved; both assignments visible | Pending |
| B13 | Member / My Tasks | Filter, submit work, check status | Relevant task displayed; pending review status | Pending |
| B14 | Supervisor / Tasks | Request revision, approve resubmission, approve second member | Task complete only when both assignees approved | Pending |
| B15 | Owner / Team | Try removing member with open tasks | Removal blocked until assignment resolved | Pending |
| B16 | Member / Library | Upload sample text/PDF, open folder, search, download | Correct folder count, bytes and original contents | Pending |
| B17 | Another member / Library | Try deleting another member's file | Forbidden unless manager | Pending |
| B18 | Two members / Discussion | Send, edit and delete own message | Other session sees updated message on refresh/poll | Pending |
| B19 | Supervisor / Meetings | Schedule/edit agenda and cancel test meeting | Correct Bangladesh civil time; relevant notices | Pending |
| B20 | Member / Notifications | Click bell, mark read, view all | Floating panel opens without page navigation; count updates | Pending |
| B21 | Member / Notifications | Click notification while editing; close with Escape/outside | Relevant route opens when intentionally selected; opening/closing alone preserves draft | Pending |
| B22 | Owner / Manage Research | Archive and restore project | Archived read-only; restore re-enables edits | Pending |
| B23 | Owner / Manage Research | Transfer ownership to supervisor | New owner has controls; previous owner loses them | Pending |
| B24 | New owner / Team | Remove a member with completed/no tasks | Removed member cannot reopen project or files | Pending |
| B25 | New owner / Manage Research | Delete disposable file then project with exact title | File/project removed; wrong title rejected | Pending |
| B26 | Mobile browser / all main pages | Inspect narrow viewport and navigation | No horizontal page overflow; bell and forms usable | Pending |
| B27 | All roles / session | Sign out then try restricted page | Login required; no unauthorized content | Pending |
| B28 | Backend / terminal | Run live audit after manual testing | Zero failed checks and warning groups | Pending |

Record browser, viewport, build version, date and role for each failure. Existing historical data and production credentials must never be included in screenshots shared outside the team.
