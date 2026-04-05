Build a production-ready frontend web app for a **Customer Visit System** (multi-tenant, face-recognition based) using a modern, beautiful admin design system.

I will provide `swagger.yaml` (OpenAPI 3.1) as the API source of truth.  
Use that file to generate typed API integration and keep request/response contracts aligned.

## Product context
This system tracks customer/staff visits detected by cameras, supports face image management, analytics, worker monitoring, and role-based tenant management.

## Tech requirements
- React + TypeScript
- Vite
- Modern UI system (clean enterprise dashboard style, responsive)
- Routing with protected routes
- Reusable API client layer generated/typed from swagger
- Token-based auth (JWT Bearer)
- Store token securely in browser storage and attach `Authorization: Bearer <token>`
- Support tenant context via `X-Tenant-ID` header when applicable

## Authentication & authorization
Implement login and role-aware UX for these roles:
- `system_admin`
- `tenant_admin`
- `site_manager`
- `worker`

Required auth flows:
1. Login via `/v1/auth/token`
2. Fetch current user via `/v1/me`
3. Change own password via `/v1/me/password`
4. For system admin: support tenant context switch via `/v1/auth/switch-view`
   - Global view (all tenants) and tenant-scoped view
   - Update token and UI context after switch

## Core pages/modules to build
### 1) Login
- Role selector
- Username/password
- Tenant ID required for non-system-admin login
- Good validation and error states

### 2) App shell
- Sidebar + topbar + user menu
- Dynamic navigation by role and current context (global vs tenant)
- Tenant switcher for system admin

### 3) Dashboard
- KPI cards (today visits, total customers, total staff, active sites)
- Recent visits list
- Visitor trend chart
- System status widgets (API/processing/database)

### 4) Tenants (system admin global)
- List/create/update/delete tenants
- Toggle tenant active status

### 5) Users (system admin)
- List/create/update/delete users
- Toggle user status
- Change user password
- Tenant assignment in forms

### 6) Sites
- List/create/update/delete sites

### 7) Cameras
- List/create/update/delete cameras by site
- Camera type support: RTSP + webcam
- Stream controls:
  - start/stop stream
  - start/stop processing
  - stream status indicators
- Real-time status updates if API supports SSE endpoint

### 8) Workers
- Worker list with status health
- Filtering/search
- Worker details modal
- Cleanup stale workers
- Worker operations (where API allows)

### 9) Staff
- CRUD staff
- Site assignment
- Staff details with face gallery support
- Face image upload/delete/recalculate/test-recognition actions where available

### 10) Customers
- CRUD customers
- Customer details modal
- Face gallery and image operations
- Similar customers discovery
- Merge (single + bulk)
- Bulk delete
- Reassign visit / reassign face image
- Backfill face images

### 11) Visits
- Visit gallery/list view
- Filters: site + date range
- Infinite load or pagination
- Multi-select actions:
  - delete selected
  - merge selected
- Visit details modal
- Remove visit face detection
- Reassign visit to another customer

### 12) Reports
- Visitor trends (`/v1/reports/visitors`)
- Demographics (`/v1/reports/demographics`)
- Charts for:
  - time trends
  - visitor type
  - gender
  - age groups
  - day-of-week / hourly patterns
- Export-ready table/chart layout (CSV export UX is enough)

### 13) API Keys
- List/create/update/delete API keys
- Show plaintext key only once after creation
- Copy-to-clipboard
- Expiry/status visualization

### 14) Jobs
- List jobs
- Job details/status
- Cancel/delete job actions for async operations feedback

## UX quality requirements
- Professional, modern UI with strong visual hierarchy
- Responsive desktop-first dashboard, still usable on tablet
- Empty states, loading skeletons/spinners, meaningful error states
- Confirmation dialogs for destructive actions
- Optimistic updates where safe, otherwise reliable refetch
- Clear toasts for success/failure

## Data/API implementation rules
- Use swagger contracts as authoritative
- No hardcoded seed/mock data in production path
- Centralized API error handling (401, 403, 422, 5xx)
- Consistent date/time formatting
- Strong typing for all DTOs and query params

## Routing expectations
Public:
- `/login`

Protected:
- `/dashboard`
- `/sites`
- `/cameras`
- `/workers`
- `/staff`
- `/customers`
- `/visits`
- `/reports`
- `/tenants`
- `/users`
- `/api-keys`

Enforce role-based access in route guards and navigation visibility.

## Deliverables
1. Complete frontend app scaffold and pages
2. Typed API client integrated with provided swagger
3. Reusable components (tables, forms, filters, dialogs, status badges)
4. Role-based route guards + tenant context switching
5. README with setup instructions and env var:
   - `VITE_API_URL`
