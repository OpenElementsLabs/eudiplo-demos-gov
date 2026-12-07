# Demo Government test PID issuer

Demo Government is a Next.js app that issues test person identification data
(PID) credentials to a European Digital Identity (EUDI) wallet, such as
Paradym. The app uses the `demo-gov-issuer` tenant of
[EUDIPLO](https://github.com/openwallet-foundation-labs/eudiplo) to issue
credentials of type `https://gov.eudi.solutions/vct/pid`.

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

A wallet takes what it shows from three places:

| Shown in the wallet | Where it comes from |
|---|---|
| Issuer name and logo | The issuer display in `issuance/issuance.json` of the `demo-gov-issuer` tenant, with `wallet/logo.png`. |
| Card drawn with the holder's data | The type metadata that this app serves at `/vct/pid`, with the template `wallet/card-template.svg`. |
| Card in wallets without SVG templates | The credential display in `issuance/credentials/pid.json`: Test ID (English) or Test-Ausweis (German), white text on `#0b3a75`, with `wallet/card.png`. |

Wallets copy all of this when they receive a credential. To see a change,
issue a new test ID.

> **Note:** Paradym shows **Unknown Organization** unless the issuer metadata
is signed with an access certificate from a list that Paradym trusts, such as
an EUDI Hub sandbox access certificate. The display settings don't change this
badge.

The images are rendered from `wallet/card.svg` and `wallet/logo.svg`. If you
change an SVG, render it to PNG again at the same size: 1200 × 756 for the
card, 512 × 512 for the logo.

### Where the tenant configuration lives

The EUDIPLO instance at `https://service.eudi.solutions` imports its tenants
from the `config/` folder of
[eudiplo-demos-infra](https://github.com/OpenElementsLabs/eudiplo-demos-infra)
on every start, and refuses changes through its API. To change the issuer or
the credential display in production, change `config/demo-gov-issuer` there in
a pull request, and raise `metadata.generation` in every file that you change.

The tenant folder `eudiplo/config/demo-gov-issuer` in this repository is a copy
for the local EUDIPLO. Its client and its signing key are local stand-ins:
copy only the files in `issuance/` and `images/` to the infra repository.

### Draw the card from the holder's data

A wallet that supports SD-JWT VC SVG templates, such as Paradym, draws the
card itself, with the holder's surname, given names, birth date, and country
on it. The app serves what the wallet needs:

| Route | Content |
|---|---|
| `/vct/pid` | The type metadata: the card name, the claim labels in English and German, and the SVG template with the claim that fills each placeholder. |
| `/vct/pid/card.svg` | The SVG template, `wallet/card-template.svg`. |

A wallet fetches the type metadata only when the credential type, `vct`, is
an `https` URL, so the `vct` of the test PID is
`https://gov.eudi.solutions/vct/pid`. The app builds the `vct` in the metadata
from the host that the wallet requested, so the two values match. Behind a
proxy, the proxy must pass the `X-Forwarded-Host` and `X-Forwarded-Proto`
headers.

> **Caution:** EUDIPLO verifiers compare `vct_values` exactly. A verifier that
requests the test PID must list both `https://gov.eudi.solutions/vct/pid` and
`urn:demo:pid:1`, the type of the test IDs that were issued before.

When you edit the template, keep the following in mind:

- Each placeholder, such as `{{family_name}}`, must name an `svg_id` in
  `lib/pid-type.ts`. This also applies to placeholders in comments. Otherwise,
  the wallet doesn't draw the card.
- The wallet inserts claim values as they are. It can't change their case or
  format, so the birth date shows as `1990-05-12`.
- A claim in an array, such as `nationalities`, can't be on the card.
- Keep the template self-contained, without scripts, external fonts, or
  external images, at 856 × 540, the size of an ID card.
- Restart the app after an edit. The app reads the template once and computes
  its integrity hash from it.

### Test with a local EUDIPLO

`eudiplo/docker-compose.yml` runs EUDIPLO 10.1.0 with the tenant folder of this
repository. A wallet on your phone needs to reach it over `https`, for example
through a [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
quick tunnel.

1.  Start a tunnel to EUDIPLO, and note the `https://…trycloudflare.com` URL
    that it prints:

    ```bash
    cloudflared tunnel --url http://localhost:3000
    ```

1.  Copy `eudiplo/.env.example` to `eudiplo/.env`. Set `PUBLIC_URL` to the
    tunnel URL, and fill in the secrets.
1.  Start EUDIPLO:

    ```bash
    docker compose -f eudiplo/docker-compose.yml up -d
    ```

1.  Start the app against it, with `EUDIPLO_URL=http://localhost:3000` and
    `EUDIPLO_CLIENT_SECRET` set to `DEMO_GOV_CLIENT_SECRET`.

The local test IDs use the type metadata of the production app. To try a
template change, also serve the app through a tunnel, and set `vct` in
`eudiplo/config/demo-gov-issuer/issuance/credentials/pid.json` to
`https://<app tunnel>/vct/pid` while you test.

> **Note:** EUDIPLO writes the host of `PUBLIC_URL` into its signing
certificate. When the tunnel URL changes, wallets reject the credentials. Run
`docker compose -f eudiplo/docker-compose.yml down -v` and start again.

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
| `app/vct/pid/route.ts` | Serves the SD-JWT VC type metadata of the test PID. |
| `app/vct/pid/card.svg/route.ts` | Serves the SVG template of the card. |
| `lib/eudiplo.ts` | The EUDIPLO API client. Runs only on the server. |
| `lib/pid-type.ts` | The type metadata: card names, claim labels, and the template's placeholders. |
| `wallet/` | The card image, the issuer logo, and the card template, as SVG sources and PNG files. |
| `eudiplo/` | A local EUDIPLO with a copy of the `demo-gov-issuer` tenant, for tests. |
