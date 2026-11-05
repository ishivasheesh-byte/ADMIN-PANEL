# Torkk Support System — Implementation Report

**Purpose:** Record what has been added to the admin panel and backend against `ADMIN_PANEL_SUPPORT_UI_GUIDE.md`, how the pieces connect, what has been checked, and what is still needed before the customer chatbot is complete.

**Status:** The admin support workspace and its documented admin API contract are implemented. The customer-facing chatbot experience is not fully integrated in this repository; see [Remaining work](#remaining-work-and-known-limits).

## Summary

The implementation adds a support ticket workspace and a Flow & FAQ Builder to the admin panel. Admin ticket operations use the guide’s `/api/admin/support/...` routes. Flow questions and options are stored in PostgreSQL, and publishing marks active questions as available to the customer-facing data endpoint.

The builder manages chatbot content; it does not itself run a chatbot. A customer application must fetch the published flow data, render the questions and options, and execute the configured actions.

### How the pieces connect

```text
Admin panel
   │ authenticated admin API calls
   ▼
Node admin backend ── Prisma ── PostgreSQL
                                │
                                │ active + published nodes
                                ▼
                      Go published-flow endpoint
                                │
                                ▼
                    Customer app (client work pending)
```

The admin API owns authoring and publishing. The Go endpoint exposes the published data. The customer application must provide the conversation experience on top of that data.

## Support Tickets

### Admin experience

The Support Tickets page includes:

- Five summary cards: Total Today, Open, In Progress, Resolved, and Average Resolution Time.
- Search across ticket number, subject, description, customer or driver name, and phone number.
- Filters for status, category, and priority, plus All Tickets, Assigned to Me, and Unassigned Queue tabs.
- Ticket pagination using `limit` and `offset`.
- A review drawer with ticket information, customer or driver name and phone, a call link, copy-phone action, ride reference when available, and creation time.
- Private investigation notes and a customer-facing resolution summary.
- Mark In Progress, Resolve & Notify, Close, Reopen, assign, and ticket response actions.
- Ticket creation from the admin panel.

Resolve & Notify requires a non-empty resolution summary. The backend saves the ticket update and reports whether it was able to request a customer/driver push notification. A failed notification is shown to the admin; it does not undo the saved resolution.

The list shows elapsed time since ticket creation. A resolution ETA is not shown because the application has no configured SLA or target-resolution rules from which to calculate one.

### Admin API routes

The admin panel uses these documented paths. Admin routes require a valid access token and the applicable support permission.

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/admin/support/stats` | Ticket KPIs, including today’s total and average resolution time |
| `GET` | `/api/admin/support/tickets?status=&category=&search=&limit=20&offset=0` | Filter and page through tickets |
| `GET` | `/api/admin/support/tickets/:id` | Ticket detail, customer/driver information, and responses |
| `POST` | `/api/admin/support/tickets` | Create a ticket |
| `PATCH` | `/api/admin/support/tickets/:id/status` | Update status, notes, resolution summary, optional assignment and notification |
| `PUT` | `/api/admin/support/tickets/:id/assign` | Assign a ticket |
| `POST` | `/api/admin/support/tickets/:id/respond` | Add an admin response |

The status endpoint accepts the guide’s snake_case fields, including `admin_notes`, `resolution_summary`, and `assigned_admin_id`. Status values are case-insensitive at this route. Existing `/api/support/...` routes remain mounted as compatibility paths for existing clients.

Example resolution request:

```json
{
  "status": "RESOLVED",
  "admin_notes": "Checked the delivery handoff with the rider.",
  "resolution_summary": "Your parcel was handed to the building reception desk.",
  "assigned_admin_id": "admin-id-from-the-admin-list",
  "notify": true
}
```

### Ticket data and notification behavior

The Prisma model and additive migration add `admin_notes` and `resolution_summary` to support tickets. Existing ticket fields supply status, priority, customer/driver references, ride reference, creation time, and response history.

The notification path uses the existing push notification service. A successful service call means the notification request was accepted by that service; it does not prove that a device displayed it. SMS delivery is not implemented by this change.

### Typical ticket review

1. Open Support Tickets and search or filter the queue.
2. Select a ticket to open its review drawer and inspect the customer, issue, and conversation history.
3. Add internal investigation notes as needed; those notes are saved on the ticket for admins.
4. Move the ticket to In Progress while investigating.
5. Enter a customer-facing resolution summary, then choose Resolve & Notify. The admin API saves the resolution and requests the push notification.
6. Use Close when the ticket should be closed without marking it resolved; closed or resolved tickets can be reopened from the drawer.

## Flow & FAQ Builder

### Admin experience

The builder supports the categories `PARCEL`, `RIDE`, `PASS`, `COINS`, `SAFETY`, and `GENERAL`. Admins can:

- Create and edit question nodes with an internal title and customer-facing bot message.
- Mark a node as a root topic and enter trigger keywords.
- Set an action: `NONE`, `RAISE_TICKET`, `CALL_HELPLINE`, or `RESOLVED`.
- Configure ticket sub-category and default priority for `RAISE_TICKET` nodes.
- Add clickable options, choose a next question, set an action code, and flag an urgent/destructive option.
- Activate or deactivate nodes and publish active nodes.
- See active/published state and inspect option links on each question card.

Saving a question creates an unpublished draft. Editing an existing node makes that node unpublished until the admin publishes again. Publishing first clears the current published flags, then publishes all active nodes together.

The builder prevents deactivation when another node still links to the target question. Publishing is also blocked if an active question links to a missing or inactive target. In the next-question selector, inactive targets are not offered as new choices; an existing inactive link remains visible as a disabled choice so the admin can replace or remove it.

Options are normally edited as part of the parent node, which is how the admin UI works. The standalone option routes listed in the guide are also available. Options receive IDs when saved so the standalone delete route can identify them.

### Admin flow API routes

All management routes require a valid access token and `support.read` or `support.update`, as appropriate.

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/admin/support/flows/nodes?category=PARCEL` | List nodes, optionally by category |
| `POST` | `/api/admin/support/flows/nodes` | Create a node |
| `PUT` | `/api/admin/support/flows/nodes/:id` | Replace/update a node and its options |
| `DELETE` | `/api/admin/support/flows/nodes/:id` | Soft-deactivate a node |
| `POST` | `/api/admin/support/flows/nodes/:id/options` | Add one option to a node |
| `DELETE` | `/api/admin/support/flows/options/:id` | Remove an identified option |
| `POST` | `/api/admin/support/flows/publish` | Publish all active nodes |

The node create/update handlers accept the guide’s snake_case fields (`message_text`, `is_root`, `trigger_keywords`, `action_type`, `action_category`, `default_priority`, `is_active`, and option fields such as `next_node_id`) as well as the camelCase fields used by the admin UI. A new node can also use a caller-provided string `id`; otherwise the backend generates one.

### Typical flow setup

1. Create a root topic for a category, then add the follow-up question nodes.
2. Add customer-facing messages and optional trigger keywords to each node.
3. Add options and link each option to a next question, or give it an action code for the customer client to handle.
4. Save the nodes. They remain drafts until published.
5. Publish active flows. The backend rejects publication if any active option points to a missing or inactive node.
6. Have the customer app fetch the Go published-flow endpoint and render the decision tree.

Example flow-node request body (the backend also accepts equivalent camelCase fields):

```json
{
  "id": "node_parcel_security_check",
  "category": "PARCEL",
  "title": "Parcel - Security Gate Check",
  "message_text": "Please check with building security and nearby neighbors.",
  "is_root": true,
  "trigger_keywords": ["parcel not received", "marked delivered"],
  "action_type": "NONE",
  "is_active": true,
  "options": [
    {
      "label": "I found it",
      "action_code": "flow:resolved",
      "next_node_id": null,
      "is_destructive": false,
      "display_order": 1
    }
  ]
}
```

## Customer-facing published-flow data

The Go service has a read endpoint at:

```text
GET /api/support/flows/published
```

It reads from the same `support_flow_nodes` table and returns only nodes where both `is_active` and `is_published` are true. The response includes the question text, root flag, trigger keywords, action configuration, and options.

This is a data endpoint, not a conversation engine. The customer app still needs to:

1. Fetch the published nodes.
2. Show root topics and bot messages.
3. Match typed customer text against trigger keywords if free-text matching is wanted.
4. Render clickable option buttons and follow `nextNodeId` links.
5. Perform actions such as raising a ticket, opening a phone dialer, or closing a resolved flow.

No customer-app source (`.dart` or `pubspec.yaml`) is present in this repository, so that customer UI and its interaction logic could not be wired or verified here. The Go endpoint code is registered, but the Go service was not listening on port `8080` during the latest local check.

## Database changes

The additive Prisma migration at `backend/prisma/migrations/20261019000000_support_flow_builder/migration.sql`:

- Adds `admin_notes` and `resolution_summary` columns to `support_tickets` if they are not already present.
- Creates `support_flow_nodes` with question fields, active/published flags, trigger keywords, and JSON options.
- Adds an index for category and active-state lookups.

The Prisma schema defines the corresponding `SupportFlowNode` model and ticket fields. The migration was applied to the local database during the earlier implementation work. Deployments must apply the migration to their own database before using the builder.

## Validation performed

The following checks passed during the implementation/review:

- `npm run build` in `frontend` — Vite production build succeeded.
- `npx prisma validate --schema prisma/schema.prisma` in `backend` — schema valid.
- `node --check` on the support routes, controllers, and app entry point — syntax checks passed.
- `git diff --check` — no whitespace errors; Git printed line-ending notices for pre-existing modified files.
- `go build ./...` in `Torkk-Backend-main` — Go service compiled.
- Read-only requests to the new admin paths returned `401` without a token, confirming they reach the admin authentication layer. This check did not exercise authenticated data operations.

## Remaining work and known limits

1. **Customer app integration:** Implement the published-flow client described above in the customer app and connect the ticket/phone actions. This repository contains no customer UI to modify.
2. **Start/deploy the Go service:** The published-flow endpoint is in the Go router, but the service must be running and use the same PostgreSQL database for customers to fetch published nodes.
3. **Define ticket SLAs:** Provide target-resolution times by category or priority before adding an ETA column. No SLA values are assumed by this implementation.
4. **Authenticated end-to-end check:** Sign in with an admin account and exercise list, create, edit, deactivate, publish, ticket resolution, and notification flows against the target environment.


## Main implementation files

- `frontend/src/pages/SupportDesk.jsx` — support ticket dashboard and review drawer.
- `frontend/src/pages/SupportFlowBuilder.jsx` — flow authoring and publishing UI.
- `frontend/src/components/Sidebar.jsx` and `frontend/src/App.jsx` — builder navigation and route.
- `backend/src/routes/adminSupport.js` and `backend/src/routes/supportFlows.js` — admin support API routes.
- `backend/src/controllers/supportController.js` and `backend/src/controllers/supportFlowController.js` — ticket and flow behavior.
- `backend/prisma/schema.prisma` and `backend/prisma/migrations/20261019000000_support_flow_builder/migration.sql` — persistence model and migration.
- `Torkk-Backend-main/internal/support/handler.go` and `Torkk-Backend-main/internal/server/routes/routes.go` — customer-facing published-flow data endpoint.
