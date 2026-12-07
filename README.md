# Demo Government test PID issuer

Demo Government is a Next.js app that issues test person identification data
(PID) credentials to a European Digital Identity (EUDI) wallet, such as
Paradym. The app uses the `demo-gov-issuer` tenant of
[EUDIPLO](https://github.com/openwallet-foundation-labs/eudiplo) to issue
credentials of type `urn:demo:pid:1`.

The app is part of the EUDIPLO demo set. Its intro page links to the demo
overview and to the next demo. To try the whole demo set without running it
yourself, see the [deployed demo suite](https://eudi.solutions).

> Need help running EUDIPLO in production or connecting it to your services?
[Support & Care for EUDIPLO](https://open-elements.com/eudiplo) offers support,
integration, and further development from active contributors to the project.

Live: https://gov.eudi.solutions (EUDIPLO backend: https://service.eudi.solutions)

![The Demo Government intro page, with an Issue a test ID button and three steps: fill in a test person, issue to wallet, and accept in your wallet.](docs/images/intro.png)

> **Note:** Demo Government isn't a real government service. Every credential
that it issues contains test data.

## Before you begin

To run the app, you need the following:

- Node.js 20.9 or later.
- The client secret of the `demo-gov-issuer-admin` client in EUDIPLO.
- An EUDI wallet app on your phone, such as Paradym.

## Run the app locally

1.  Copy the example environment file:

    ```bash
    cp .env.example .env.local
    ```

1.  In `.env.local`, set `EUDIPLO_CLIENT_SECRET` to your client secret.

1.  Install the dependencies:

    ```bash
    npm install
    ```

1.  Start the development server:

    ```bash
    npm run dev
    ```

1.  In your browser, open `http://localhost:3000`.

## Configure the app

The app reads the following environment variables when it handles a request,
not when it builds. You can run `npm run build` without setting them.

| Variable | Required | Description |
|---|---|---|
| `EUDIPLO_URL` | Yes | The base URL of EUDIPLO, without a trailing slash. |
| `EUDIPLO_CLIENT_ID` | Yes | The ID of the tenant admin client. The client needs the `issuance:offer` scope. |
| `EUDIPLO_CLIENT_SECRET` | Yes | The secret of the tenant admin client. |
| `CREDENTIAL_CONFIG_ID` | No | The credential configuration to issue. The default is `pid`. |
| `DEMO_HUB_URL` | No | The URL of the **Back to overview** link on the intro page. |
| `NEXT_DEMO_URL` | No | The URL of the **Next** link on the intro page. |

## Issue a test PID

1.  Open `http://localhost:3000` and click **Issue a test ID**.
1.  Click **Fill Adult** or **Fill Minor** to load a demo identity. You can
    edit every field.
1.  Click **Issue to wallet**. The app shows a QR code.
1.  Scan the QR code with your wallet app, and then accept the credential.

Before you click Issue to wallet, the form looks like this:

![The issuer form filled with Erika Mustermann, born 12 May 1990. The age flags show yes for 12, 14, 16, 18, and 21, and no for 65.](docs/images/issuer-form.png)

The page shows the status of the offer until the wallet receives the
credential, or until the offer fails or expires.

> **Caution:** Don't open, preview, or fetch an offer URI yourself. The first
request consumes the offer, and the wallet can't use it after that.

## How issuance works

When you submit the form, the following happens:

1.  The browser sends the form data to `POST /api/offers`.
1.  The server validates the data again and converts it to PID claims. The
    server derives the age flags `age_equal_or_over` `12`, `14`, `16`, `18`,
    `21`, and `65` from the birth date, so the flags always match it.
1.  The server requests an OAuth 2.0 access token from EUDIPLO with the client
    credentials grant. It caches the token until shortly before the token
    expires.
1.  The server asks EUDIPLO to create a credential offer that uses the
    pre-authorized code flow and contains the claims.
1.  The server returns the offer URI as a QR code. The offer is single-use and
    expires after 10 minutes.
1.  The browser polls `GET /api/offers/{session}` every 2 seconds. The
    response contains one of the following statuses: `active`, `fetched`,
    `completed`, `failed`, or `expired`.

The client secret never reaches the browser. Only `lib/eudiplo.ts` uses the
secret, and that module is marked `server-only`. The browser communicates only
with the `/api/offers` routes.

## Project structure

The following table describes the main files:

| File | Description |
|---|---|
| `app/page.tsx` | The intro page, served at `/`. |
| `app/issue/page.tsx` | The issuer page, served at `/issue`. |
| `app/issue-form.tsx` | The form, the QR code, the expiry countdown, and the status polling. |
| `app/api/offers/route.ts` | Creates an offer and returns it as a QR code. |
| `app/api/offers/[session]/route.ts` | Returns the status of an offer session. |
| `lib/pid.ts` | The input type, the demo identities, validation, and the mapping to PID claims. |
| `lib/eudiplo.ts` | The EUDIPLO API client. Runs only on the server. |
