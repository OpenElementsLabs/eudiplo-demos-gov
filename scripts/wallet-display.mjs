// Sets how wallets show Demo Government and its test PID: the issuer's name and
// logo, and the card's name, colours and background image (wallet/*.png).
//
//   npm run wallet-display              shows the current and the planned display
//   npm run wallet-display -- --apply   uploads the images and stores the display
//
// Needs a client with the issuance:manage role: EUDIPLO_ADMIN_CLIENT_ID and
// EUDIPLO_ADMIN_CLIENT_SECRET, or else EUDIPLO_CLIENT_ID and EUDIPLO_CLIENT_SECRET.
// EUDIPLO_TENANT_ID (default demo-gov-issuer) is used only to check the result.

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

process.on("uncaughtException", (error) => {
  console.error(error.message);
  process.exit(1);
});

const apply = process.argv.includes("--apply");
const base = required("EUDIPLO_URL").replace(/\/+$/, "");
const admin = Boolean(process.env.EUDIPLO_ADMIN_CLIENT_ID);
const clientId = required(admin ? "EUDIPLO_ADMIN_CLIENT_ID" : "EUDIPLO_CLIENT_ID");
const clientSecret = required(admin ? "EUDIPLO_ADMIN_CLIENT_SECRET" : "EUDIPLO_CLIENT_SECRET");
const credentialId = process.env.CREDENTIAL_CONFIG_ID || "pid";
const tenant = process.env.EUDIPLO_TENANT_ID || "demo-gov-issuer";

const COLORS = { background_color: "#0b3a75", text_color: "#ffffff" };

const issuerDisplay = (logo) => [
  { locale: "en-US", name: "Demo Government", logo: { uri: logo, alt_text: "Demo Government shield" } },
  { locale: "de-DE", name: "Demo Government", logo: { uri: logo, alt_text: "Wappenschild der Demo Government" } },
];

const cardDisplay = (logo, card) => [
  {
    locale: "en-US",
    name: "Test ID",
    description: "Test identity (PID) from Demo Government. For demos only, not valid for real use.",
    ...COLORS,
    background_image: { uri: card },
    logo: { uri: logo },
  },
  {
    locale: "de-DE",
    name: "Test-Ausweis",
    description: "Test-Identität (PID) der Demo Government. Nur für Demos, nicht für den echten Gebrauch.",
    ...COLORS,
    background_image: { uri: card },
    logo: { uri: logo },
  },
];

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing environment variable ${name}. Set it in .env.local.`);
    process.exit(1);
  }
  return value;
}

// The cause of an error response: its text, or the title of an HTML error page.
async function detail(res) {
  const text = await res.text();
  const title = /<title>([^<]*)<\/title>/i.exec(text)?.[1];
  return title ? `HTML page "${title.trim()}"` : text.slice(0, 300);
}

async function token() {
  const res = await fetch(`${base}/api/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
  }).catch((error) => {
    throw new Error(`Could not reach ${base}: ${error.cause?.code ?? error.message}`);
  });
  if (!res.ok) throw new Error(`Token request failed (${res.status}): ${await detail(res)}`);
  return (await res.json()).access_token;
}

const accessToken = await token();

async function api(path, init = {}) {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!res.ok) {
    const hint = res.status === 401 || res.status === 403 ? " The client needs the issuance:manage role." : "";
    throw new Error(`${init.method ?? "GET"} ${path} failed (${res.status}): ${await detail(res)}${hint}`);
  }
  return res.status === 204 ? undefined : res.json();
}

async function image(file, stem) {
  const bytes = await readFile(new URL(`../wallet/${file}`, import.meta.url));
  const hash = sha256(bytes);
  // The hash in the name keeps names unique: EUDIPLO resolves a file name to the first upload with that name.
  return { bytes, hash, fileName: `${stem}-${hash.slice(0, 12)}.png` };
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Keeps an image the display already points to if it is the same file, and uploads it otherwise. */
async function imageUri(img, currentUris) {
  for (const uri of new Set(currentUris.filter((u) => u?.startsWith("http")))) {
    try {
      const res = await fetch(uri);
      if (res.ok && sha256(Buffer.from(await res.arrayBuffer())) === img.hash) return uri;
    } catch {
      // Not reachable: upload it again.
    }
  }
  if (!apply) return `(${img.fileName}, uploaded with --apply)`;
  const form = new FormData();
  form.append("file", new Blob([img.bytes], { type: "image/png" }), img.fileName);
  await api("/api/storage", { method: "POST", body: form });
  console.log(`Uploaded ${img.fileName}`);
  // EUDIPLO replaces an uploaded file's name with its public URL when it stores the display.
  return img.fileName;
}

/** Claim fields without a label: wallets then show the raw claim name. */
function unlabelled(fields = [], parent = []) {
  return fields.flatMap((field) => {
    const path = [...parent, ...field.path.map((p) => p ?? "*")];
    if (field.children?.length) return unlabelled(field.children, path);
    return field.display?.length ? [] : [path.join(".")];
  });
}

const json = (value) => JSON.stringify(value, null, 2);
const same = (a, b) => json(a) === json(b);

function show(title, current, next) {
  console.log(`\n${title}`);
  console.log(`  now:     ${current.length ? json(current).replaceAll("\n", "\n  ") : "(none)"}`);
  console.log(same(current, next) ? "  planned: no change" : `  planned: ${json(next).replaceAll("\n", "\n  ")}`);
}

const issuance = await api("/api/issuer/config");
const credential = await api(`/api/issuer/credentials/${encodeURIComponent(credentialId)}`);
const currentIssuer = issuance.display ?? [];
const currentCard = credential.config?.display ?? [];

const logo = await image("logo.png", "demo-gov-logo");
const card = await image("card.png", "demo-gov-card");
const logoUri = await imageUri(logo, [...currentIssuer, ...currentCard].map((d) => d.logo?.uri));
const cardUri = await imageUri(card, currentCard.map((d) => d.background_image?.uri));
const nextIssuer = issuerDisplay(logoUri);
const nextCard = cardDisplay(logoUri, cardUri);

show("Issuer display (name and logo of the organization)", currentIssuer, nextIssuer);
show(`Card display (credential configuration ${credentialId})`, currentCard, nextCard);

const missing = unlabelled(credential.fields);
if (missing.length) console.log(`\nClaims without a label, shown by their raw name: ${missing.join(", ")}`);

if (!apply) {
  console.log("\nDry run: nothing changed. Run with --apply to upload the images and store the display.");
  process.exit(0);
}

if (same(currentIssuer, nextIssuer) && same(currentCard, nextCard)) {
  console.log("\nThe display is already up to date.");
}
if (!same(currentIssuer, nextIssuer)) {
  await api("/api/issuer/config", { method: "POST", body: JSON.stringify({ display: nextIssuer }) });
  console.log("\nStored the issuer display.");
}
if (!same(currentCard, nextCard)) {
  // The update replaces `config` as a whole, so it carries every other setting unchanged.
  await api(`/api/issuer/credentials/${encodeURIComponent(credentialId)}`, {
    method: "PATCH",
    body: JSON.stringify({ config: { ...credential.config, display: nextCard } }),
  });
  console.log(`Stored the card display of ${credentialId}.`);
}

// Check what wallets will read.
const metaUrl = `${base}/.well-known/openid-credential-issuer/issuers/${encodeURIComponent(tenant)}`;
const meta = await fetch(metaUrl, { headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : undefined));
if (!meta) {
  console.log(`\nCould not read ${metaUrl} to check the result.`);
  process.exit(0);
}
const supported = meta.credential_configurations_supported?.[credentialId];
const published = supported?.credential_metadata?.display ?? supported?.display ?? [];
console.log(`\nIssuer metadata (${metaUrl}):`);
console.log(`  issuer: ${(meta.display ?? []).map((d) => `${d.name} [${d.locale}]`).join(", ") || "no display"}`);
console.log(`  card:   ${published.map((d) => `${d.name} [${d.locale}]`).join(", ") || "no display"}`);
const urls = new Set([...(meta.display ?? []), ...published].flatMap((d) => [d.logo?.uri, d.background_image?.uri]).filter(Boolean));
for (const url of urls) {
  const res = await fetch(url).catch(() => undefined);
  console.log(`  ${res?.ok ? "ok " : "BAD"} ${res?.headers.get("content-type") ?? res?.status ?? "unreachable"}  ${url}`);
}
