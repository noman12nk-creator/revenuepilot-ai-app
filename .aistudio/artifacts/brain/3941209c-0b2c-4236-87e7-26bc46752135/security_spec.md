# RevenuePilot AI — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every `/workspaces/{workspaceId}` document is keyed by `request.auth.uid` (`workspaceId == request.auth.uid`) and must have `ownerId == request.auth.uid`. Cross-tenant reads (`get`, `list`) and writes (`create`, `update`, `delete`) are mathematically impossible.
2. **Verified Identity Enforcement**: Every read and write requires `request.auth != null && request.auth.token.email_verified == true`. Unverified email/password accounts cannot read or write Firestore documents until verified.
3. **Master Gate Relational Integrity**: Every `/workspaces/{workspaceId}/leads/{leadId}` document belongs to parent `/workspaces/{workspaceId}`, enforces `ownerId == request.auth.uid` and `workspaceId == workspaceId`, and verifies via `get(/databases/$(database)/documents/workspaces/$(workspaceId)).data.ownerId == request.auth.uid` on single-document operations (`get`, `create`, `update`, `delete`).
4. **Cost-Safe List Enforcer**: `/workspaces` forbids `list` altogether (`allow list: if false`). `/workspaces/{workspaceId}/leads` enforces `request.auth.uid == workspaceId && resource.data.ownerId == request.auth.uid && resource.data.workspaceId == workspaceId` without `get()`/`exists()` inside `allow list`.
5. **Temporal & Immutable Field Integrity**: `createdAt` and `updatedAt` are server timestamps validated against `request.time`. `ownerId`, `workspaceId`, `id`, `inquiryDate`, and `createdAt` are immutable across all updates.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Workspace Read**: `auth = null`, `get('/workspaces/userA')` -> Denied by `isSignedIn()`.
2. **Unverified Email Spoof Write**: `auth = { uid: 'userA', token: { email_verified: false } }`, `set('/workspaces/userA', validPayload)` -> Denied by `isVerifiedUser()`.
3. **Cross-Tenant Workspace PII Read**: `auth = { uid: 'userB', email_verified: true }`, `get('/workspaces/userA')` -> Denied by `isWorkspaceOwner(workspaceId)`.
4. **Workspace Enumeration (`list`)**: `auth = { uid: 'userA', email_verified: true }`, `list('/workspaces')` -> Denied (`allow list: if false`).
5. **Cross-Tenant Lead Scraping (`list`)**: `auth = { uid: 'userB', email_verified: true }`, `list('/workspaces/userA/leads')` -> Denied by `request.auth.uid == workspaceId && existing().ownerId == request.auth.uid`.
6. **Shadow Field Injection on Create**: Valid `Workspace` payload + `"isAdmin": true` -> Denied by `data.keys().hasOnly(...)`.
7. **Shadow Field Injection on Update**: `update('/workspaces/userA', { isSubscribed: true, updatedAt: request.time })` -> Denied by `isValidWorkspace(incoming())` AND `affectedKeys().hasOnly(...)`.
8. **Owner Hijack on Update**: `update('/workspaces/userA/leads/lead1', { ownerId: 'userB', updatedAt: request.time })` -> Denied by `isValidLead(incoming())`, `incoming().ownerId == existing().ownerId`, and `affectedKeys().hasOnly(...)`.
9. **Client Timestamp Forgery**: `create('/workspaces/userA', { ...valid, createdAt: Timestamp(2020, 1, 1) })` -> Denied by `incoming().createdAt == request.time`.
10. **Denial-of-Wallet 1MB String Poisoning**: `update('/workspaces/userA/leads/lead1', { notes: 'x'.repeat(50000), updatedAt: request.time })` -> Denied by `data.notes.size() <= 2000` in `isValidLead(incoming())`.
11. **Path ID Poisoning**: `create('/workspaces/userA/leads/bad$id!spaces', validPayload)` -> Denied by `isValidId(leadId)`.
12. **Orphaned Subcollection Lead Create**: Creating `/workspaces/userA/leads/lead1` when `/workspaces/userA` does not exist -> Denied by `parentWorkspaceOwnedByUser(workspaceId)`.
