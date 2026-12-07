# Demo Government · Test PID issuer

Single page that issues **demo** PIDs (`urn:demo:pid:1`) from the
`demo-gov-issuer` tenant of EUDIPLO into an EUDI wallet such as Paradym.

Live: https://gov.eudi.solutions (backend: https://service.eudi.solutions)

```bash
cp .env.example .env.local   # fill in EUDIPLO_CLIENT_SECRET
npm install
npm run dev                  # http://localhost:3000
```

- "Fill Adult" / "Fill Minor" load the two demo identities; every field can be edited.
- The age flags (`age_equal_or_over.12 … 65`) are derived from the birth date on the server.
- Each QR code is a single-use offer (10 minutes). Never open or preview the
  offer URL yourself: the first fetch consumes it.
- The client secret stays on the server (`lib/eudiplo.ts`); the browser only talks to `/api/offers`.

`/` is the demo intro (demo 01 of 03, the start of the tour); the issuer is
at `/issue`. `DEMO_HUB_URL` and `NEXT_DEMO_URL` set the intro's links to
the demo overview and the next demo (Neon Nights).
