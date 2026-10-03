# Calendar Worker Contract

**Status (2026-10-03):** The hosting assumption changed. Kiosk delivery is now the LAN-only local server, and the Cloudflare Access model is superseded (ImplementationPlan_Addendum.md §13, §19). The payload and privacy rules below (busy block only, no `localStorage` cache, no stale private data, structured errors) remain the intended minimization policy. The endpoint host and the "Frontend Settings" precondition must be revised for a LAN-only model before implementation.

This document fixes the future `/api/calendar` contract before Cloudflare Pages / Workers are implemented.
Do not add real Worker code, secrets, calendar IDs, private URLs, OAuth tokens, or real event details until the access-control model is verified.

## Endpoint

```text
GET /api/calendar
```

The endpoint must return normalized `CalendarData`. It must not return Google Calendar API payloads, provider-specific error payloads, token metadata, private calendar IDs, or raw OAuth state.

## Initial Privacy Mode

Initial private calendar mode is busy block only.

Rules:

- Event title must be the fixed display label `予定あり`.
- `location` must be omitted.
- `calendarName` must be omitted.
- Attendee, organizer, description, meet link, conference data, reminder, visibility, and calendar identifier fields must not be present.
- Busy block data is private data. It must not be cached in `localStorage`.
- Failed private fetches must not display stale private data.

Example success payload:

```json
{
  "items": [
    {
      "id": "busy-2026-05-30-0900",
      "title": "予定あり",
      "startsAt": "2026-05-30T09:00:00+09:00",
      "endsAt": "2026-05-30T10:00:00+09:00"
    }
  ]
}
```

## Error Payload

Worker errors must use the shared structured error shape.

```json
{
  "error": {
    "code": "AUTH_ERROR",
    "message": "Reauthentication required",
    "retryable": false
  }
}
```

Rules:

- `code` must be one of the frontend `WidgetErrorCode` values.
- `message` must be safe for UI and logs.
- Provider responses, request headers, Authorization values, tokens, private URLs, event titles, locations, and calendar names must not appear in the error response.

## Frontend Settings

Normal operation remains `provider: "localDate"` until a LAN-only access-control model is decided (ImplementationPlan_Addendum.md §19).

Private calendar responses must not be read from or written to the `localStorage` cache, and a failed fetch must not fall back to stale private data.

The `workerJson` provider and the `privateData: true` / `privateNoStore` cache opt-out that used to implement this were removed on 2026-10-03 because they were never used (ImplementationPlan_Addendum.md §20). Re-implement the opt-out, with tests, together with the private calendar provider.
