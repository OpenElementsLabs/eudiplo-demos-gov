import "server-only";

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { AGE_THRESHOLDS } from "@/lib/pid";

/**
 * SD-JWT VC type metadata of the test PID. The credential's `vct` is the URL
 * of this metadata, so a wallet can fetch it and draw the card from the
 * holder's own data with the SVG template.
 */

export const TYPE_PATH = "/vct/pid";
export const TEMPLATE_PATH = `${TYPE_PATH}/card.svg`;

const BLUE = "#0b3a75";

let template: Buffer | undefined;

/** The card template: wallets fill each `{{svg_id}}` with a claim value. */
export function cardTemplate(): Buffer {
  template ??= readFileSync(path.join(process.cwd(), "wallet", "card-template.svg"));
  return template;
}

/**
 * The scheme and host the wallet used to reach this app. The `vct` of the
 * metadata must match the credential's `vct` exactly, so it is built from
 * what the wallet asked for, not from the app's own address.
 */
export function publicOrigin(request: Request): string {
  const url = new URL(request.url);
  const first = (value: string | null) => value?.split(",")[0].trim() || undefined;
  const host = first(request.headers.get("x-forwarded-host")) ?? first(request.headers.get("host")) ?? url.host;
  const proto = first(request.headers.get("x-forwarded-proto")) ?? url.protocol.slice(0, -1);
  return `${proto}://${host}`;
}

type Label = { en: string; de: string };

const label = ({ en, de }: Label) => [
  { locale: "en-US", label: en },
  { locale: "de-DE", label: de },
];

/** Claims with labels, and the `svg_id` of each one the card shows. */
const claims: { path: string[]; label: Label; svgId?: string }[] = [
  { path: ["family_name"], label: { en: "Surname", de: "Name" }, svgId: "family_name" },
  { path: ["given_name"], label: { en: "Given names", de: "Vornamen" }, svgId: "given_name" },
  { path: ["birthdate"], label: { en: "Date of birth", de: "Geburtsdatum" }, svgId: "birthdate" },
  // Arrays can't be on the card: a claim path may not hold an array index.
  { path: ["nationalities"], label: { en: "Nationalities", de: "Staatsangehörigkeiten" } },
  { path: ["address"], label: { en: "Address", de: "Anschrift" } },
  { path: ["address", "street_address"], label: { en: "Street", de: "Straße" }, svgId: "street_address" },
  { path: ["address", "postal_code"], label: { en: "Postal code", de: "Postleitzahl" }, svgId: "postal_code" },
  { path: ["address", "locality"], label: { en: "City", de: "Ort" }, svgId: "locality" },
  { path: ["address", "country"], label: { en: "Country", de: "Land" }, svgId: "country" },
  { path: ["age_equal_or_over"], label: { en: "Age checks", de: "Altersangaben" } },
  ...AGE_THRESHOLDS.map((age) => ({
    path: ["age_equal_or_over", age],
    label: { en: `${age} or older`, de: `${age} oder älter` },
  })),
];

export function pidTypeMetadata(origin: string) {
  const integrity = `sha256-${createHash("sha256").update(cardTemplate()).digest("base64")}`;
  const rendering = {
    // For wallets that can't draw the template.
    simple: { background_color: BLUE, text_color: "#ffffff" },
    svg_templates: [
      {
        uri: `${origin}${TEMPLATE_PATH}`,
        "uri#integrity": integrity,
        // No color_scheme: the dark card suits a light and a dark wallet alike.
        properties: { orientation: "landscape", contrast: "normal" },
      },
    ],
  };

  return {
    vct: `${origin}${TYPE_PATH}`,
    name: "Demo Government test PID",
    description: "Test person identification data (PID) issued by the Demo Government demo. Not valid for real use.",
    display: [
      {
        locale: "en-US",
        name: "Test ID",
        description: "Test identity (PID) from Demo Government. For demos only, not valid for real use.",
        rendering,
      },
      {
        locale: "de-DE",
        name: "Test-Ausweis",
        description: "Test-Identität (PID) der Demo Government. Nur für Demos, nicht für den echten Gebrauch.",
        rendering,
      },
    ],
    claims: claims.map((claim) => ({
      path: claim.path,
      display: label(claim.label),
      ...(claim.svgId && { svg_id: claim.svgId }),
    })),
  };
}
