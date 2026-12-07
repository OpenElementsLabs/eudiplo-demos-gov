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

## Set how wallets show the test ID

A wallet reads the issuer's name and logo, and the card's name, colors, and
background image, from the issuer metadata that EUDIPLO publishes. Without
them, a wallet such as Paradym names the issuer **Unknown Organization** and
shows a plain card. The `wallet-display` script stores this display in the
`demo-gov-issuer` tenant:

| Shown in the wallet | Value |
|---|---|
| Issuer name and logo | Demo Government, with `wallet/logo.png` |
| Card name | Test ID (English), Test-Ausweis (German) |
| Card image and colors | `wallet/card.png`, white text on `#0b3a75` |

![The test ID card: dark blue, with a guilloche band, the Demo Government shield, and the text "Demo Government · Test identity · not valid for real use".](wallet/card.png)

To store the display:

1.  In `.env.local`, set `EUDIPLO_ADMIN_CLIENT_ID` and
    `EUDIPLO_ADMIN_CLIENT_SECRET` to a client with the `issuance:manage` role.
    Without them, the script uses `EUDIPLO_CLIENT_ID` and
    `EUDIPLO_CLIENT_SECRET`.
1.  Compare the current and the planned display. This step changes nothing:

    ```bash
    npm run wallet-display
    ```

1.  Upload the images and store the display:

    ```bash
    npm run wallet-display -- --apply
    ```

    The script then reads the issuer metadata and checks that the image URLs
    load. Running it again uploads nothing and changes nothing.

Wallets copy the display when they receive a credential. To see the new card,
issue a new test ID.

> **Note:** Paradym also shows **Unknown Organization · Organization is not
verified** for every issuer that isn't on its built-in list of trusted
organizations. The display settings don't change this badge.

The images are rendered from `wallet/card.svg` and `wallet/logo.svg`. If you
change an SVG, render it to PNG again at the same size: 1200 × 756 for the
card, 512 × 512 for the logo.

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
| `scripts/wallet-display.mjs` | Stores how wallets show the issuer and the card. |
| `wallet/` | The card image and the issuer logo, as SVG sources and PNG files. |
