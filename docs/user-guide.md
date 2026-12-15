# API Sentinel User Guide

API Sentinel watches an API for you. Your API sends it a short note about every
request (who called, from which IP, which route, what the response was), and
Sentinel stores those notes, checks them against security rules, and raises an
**alert** when something looks suspicious. Your team then investigates the alert
together.

Sentinel **does not** block traffic, scan your API, or prove that an attack
happened. It shows evidence and lets people decide.

---

## 1. First steps

### Create an account

1. Open the app and click **Need an account? Register instead**.
2. Enter your email and a password (at least 10 characters).
3. Click **Create account**. You are signed in immediately.

Already have an account? Enter your email and password and click **Sign in**.
Use **Sign out** at the top right when you are done.

### Create your first workspace

A **workspace** is a container: its own sources, events, alerts and members.
You can belong to several and switch between them.

1. Open the **Workspaces** tab.
2. Fill in a **name** and an optional **description**.
3. Click **Create workspace**. It becomes your active workspace.

### Connect an API

A **source** represents one API you want to monitor.

1. Open the **Sources** tab.
2. Type a label (for example `My Shop API`) and click **Create source**.
3. Copy the displayed **ingestion key** right away. It is shown once only.

Your API now sends events to the ingestion endpoint with this key:

```
POST /ingest/v1/events
Header: X-Source-Key: <your key>
```

Example body:

```json
{
  "event_id": "a3f1c2d4-1111-4222-8333-444455556666",
  "event_type": "request",
  "occurred_at": "2026-12-15T10:00:00Z",
  "source_ip": "203.0.113.10",
  "route_template": "/api/products",
  "method": "GET",
  "status_code": 200,
  "duration_ms": 42
}
```

Rules for the body:

- `event_id` must be a unique UUID for each request.
- `route_template` is the route **pattern** (`/items/{id}`), not the real URL,
  and must not contain `?` or `#`.
- `occurred_at` must include a timezone (`Z` for UTC).
- Only these fields are accepted; anything else is rejected.

The endpoint replies:

| Reply | Meaning |
|---|---|
| `202` | New event accepted |
| `200` | Same event sent again (nothing was duplicated) |
| `409` | Same `event_id`, different content |
| `401` | Missing, wrong, rotated or revoked key |
| `422` | Invalid data (see the message) |
| `429` | Too many events for this source in one minute |

---

## 2. The tabs

### Overview

A summary of the selected workspace and time range: total requests, failed
logins, access denials and open alerts, plus a traffic chart. Use the time
range selector to change the period, or the refresh button to reload. The page
also refreshes itself every 30 seconds. Each bar covers one minute.

### Events

Every stored request, one row each. Filter by time, source, IP, route, method,
status code or event type, then click **Apply filters**, or **Reset filters** to
clear them. Results are paginated.

### Alerts

The list of alerts raised by the detector. Filter by status, severity or
source. Click an alert to open its detail page.

### Alert detail

This is where investigation happens.

- **Why this fired**: the rule, the real count, the threshold, the time window,
  the IP and the assignee.
- **Evidence**: the exact events that were counted.
- **Investigation**: change the status, assign the alert, write a comment.
- **Comments** and **History**: discussion and every status or assignment
  change, with author and time.

Alert status can only move forward:
`new → investigating → resolved`, or `new/investigating → false positive`.
Resolved and false positive are final.

### Sources

Manage the APIs you monitor: create a source, **Rotate key** (the old key stops
working at once), or **Revoke** (the source stops sending events).

### Playground

Send test events from the browser, no terminal needed. Pick a source, click
**Rotate and reveal key**, choose the fields, and pick how many events to send:

| Choice | Sends | Triggers |
|---|---|---|
| Single event | 1 | nothing by itself |
| 5 failed logins | 5 | `failed_login_burst` |
| 101 requests | 101 | `high_request_volume` |
| 10 access denials | 10 | `repeated_access_denial` |

If an alert appears, a yellow panel names the rule, the count, the threshold,
the window and the IP. Use a **different Source IP** for each new test: a second
alert for the same rule and IP is suppressed for one window after the first.

### Team

Members of the active workspace. An owner can add an existing account by email
as `analyst` or `viewer`, and remove members.

### Workspaces

Every workspace you belong to, as a card: name, description, your role, the
number of members. Click **Switch to this workspace** to make another one
active. Below the cards, the create form and the member list of the active
workspace.

---

## 3. Roles

| Action | Owner | Analyst | Viewer |
|---|:---:|:---:|:---:|
| Read dashboard, events, alerts, alert detail | yes | yes | yes |
| Comment, change status, assign an alert | yes | yes | no |
| Create, rotate or revoke a source | yes | no | no |
| Add or remove members | yes | no | no |

Your role can be different in each workspace. The server enforces this, so a
viewer who tries a forbidden action gets an error, not a silent success.

---

## 4. The three detection rules

Each rule counts separately per **source** and per **source IP**.

| Rule | Counts | Fires at | Window | Severity |
|---|---|---:|---:|---|
| `failed_login_burst` | Events of type `login_failed` | 5 | 2 minutes | High |
| `high_request_volume` | All request events | 101 | 1 minute | Medium |
| `repeated_access_denial` | Responses 401 or 403 (not `login_failed`) | 10 | 5 minutes | Medium |

An alert is created when the count crosses the threshold, not on every event
above it. After an alert, further alerts for the same rule and IP wait one
whole window, then need a fresh crossing. Resolving an alert does not shorten
that wait.

Thresholds can be changed by the operator through environment variables; they
cannot be edited from the interface.

---

## 5. A short demo for a reviewer

1. Sign in and open **Overview**.
2. Go to **Playground**, pick a source, click **Rotate and reveal key**.
3. Send **5 failed logins** with a new Source IP.
4. Open **Alerts**, open the new alert: show the rule, the threshold, the
   evidence list.
5. Assign it, move it to **investigating**, add a comment.
6. Sign in as a second member: the comment and the history are there; reply.
7. Move it to **resolved**, reload the page: the history is still there.

---

## 6. Common problems

| Symptom | Likely cause | Fix |
|---|---|---|
| "No workspace yet" | No workspace created | Create one in **Workspaces** |
| Send button greyed out in Playground | No key revealed | Click **Rotate and reveal key** |
| No alert after sending a burst | Below threshold, or same IP suppressed | Change the Source IP |
| `401` from ingestion | Key wrong, rotated or revoked | Rotate the key in **Sources** |
| `422` from ingestion | Bad field, missing timezone, `?` in route | Fix the body, read the message |
| Page is slow the first time (cloud) | Free hosting sleeps when idle | Wait 30 to 60 seconds |
| "Session expired" | Session ended or revoked | Sign in again |
