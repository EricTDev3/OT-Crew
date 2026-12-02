# Screen checklist

As of December 1, 2026. One row per screen on the design canvases (see the Screen Markups list in build-guide.md). Update a row when its page is built or its plan changes.

Status: **Built** (checked by hand), **Partial** (built, with parts of the design left out), **Clerk** (Clerk's own screen, not restyled), **Step N** (planned in that build step), **V1** (version 1, no step yet), **Later** (after version 1).

## Public site (9 screens, MVP)

| # | Screen | Status | Notes |
| --- | --- | --- | --- |
| 1 | Landing page | Built | `/` |
| 2 | Create account | Built | `/sign-up`, Clerk's component restyled; no confirm-password field |
| 3 | Verify email | Clerk | The code step is Clerk's own look |
| 4 | Set up your company | Built | `/setup-company` (department chips); the password is set at sign-up by Clerk |
| 7 | Log in | Built | `/sign-in`; email and password are two steps (Clerk) |
| 8 | Forgot password | Later | Password reset screens are "Later" in the scope table |
| 9 | Reset link sent | Later | |
| 10 | Choose a new password | Later | |
| 11 | No access | Built | `/no-access`, with Sign out |

## Company admin (22 screens, computer)

| # | Screen | Status | Notes |
| --- | --- | --- | --- |
| 1 | Team by department | Partial | `/team`: list and invite form. Left out: grouping by department, filter and search, leads, Manage |
| 2 | New OT request | Step 4 | The form, reached from the list's New request button |
| 3 | OT request detail | Step 4 | Volunteers and crew selection |
| 4 | OT records | Step 6 | Reports by week, month, or quarter |
| 5 | OT request detail (closed) | Step 4 | |
| 6 | Edit request (modal) | Step 5 | |
| 7 | OT records, one employee | Step 6 | |
| 8 | OT requests list | Step 4 | The admin's home; `decideLanding` should send ADMIN and LEAD here (see CLAUDE.md) |
| 9 | Departments | Partial | `/departments`: add, rename, delete. Left out: Lead and Employees columns, banner, teal Add button |
| 10 | OT request detail (needs reconfirm) | Step 5 | |
| 11 | OT request detail (edit and conflict warnings) | Step 5 | |
| 12 | Notifications | Step 6 | |
| 13 | Delete department (confirm) | Partial | A native dialog; no typed name, no open-requests or employee-count lines yet |
| 14 | Person profile | V1 | |
| 15 | Remove from department (confirm) | V1 | |
| 16 | Remove from company (confirm) | V1 | Removing people is version 1 |
| 17 | Assign or change lead (modal) | Later | |
| 18 | Pending invite | V1 | Resend and cancel |
| 19 | Pending invite (after resend) | V1 | |
| 20 | Account (change password, log out) | Later | Clerk's avatar menu gives sign out for now |
| 21 | Remove a lead of one department | Later | |
| 22 | Remove a lead of several departments | Later | |

## Employee (10 screens, phone)

| # | Screen | Status | Notes |
| --- | --- | --- | --- |
| 1 | Accept invite | Clerk | The invite link opens `/sign-up`; no custom screen |
| 2 | Log in | Built | Shares `/sign-in` with everyone |
| 3 | Open requests | Step 4 | Request cards with the answer buttons |
| 4 | Available for part (sheet) | V1 | |
| 5 | Needs reconfirm | Step 5 | |
| 6 | OT has been finalized | Step 4 | Selected or Not selected |
| 7 | My responses | Step 4 | The Responses tab |
| 8 | Alerts | Step 6 | The Alerts tab |
| 9 | Account | Later | |
| 10 | No open requests | Built | `/requests`, with the tab bar. Left out: the company and department line |

## Platform admin (6 screens, Later)

Dashboard, Company detail, Create company, Edit company, Delete company, and the public Request access form. None are planned before version 1.

## Department lead (about 20 screens, Later)

The build guide lists a Lead canvas, but its link repeats the Company admin canvas, so the screens could not be listed. Find the real link and fill this section in. The LEAD role itself exists (see CLAUDE.md).

## Count

| Canvas | Screens | Built or Clerk | Partial | To do in version 1 | Later |
| --- | --- | --- | --- | --- | --- |
| Public site | 9 | 6 | 0 | 0 | 3 |
| Company admin | 22 | 0 | 3 | 15 | 4 |
| Employee | 10 | 3 | 0 | 6 | 1 |
