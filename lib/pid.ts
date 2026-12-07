/** Shared between the form (client) and the API route (server). */

export type PidInput = {
  givenName: string;
  familyName: string;
  birthdate: string; // YYYY-MM-DD
  nationality: string; // ISO 3166-1 alpha-2
  streetAddress: string;
  locality: string;
  postalCode: string;
  country: string; // ISO 3166-1 alpha-2
};

export const presets: Record<"adult" | "minor", { label: string; value: PidInput }> = {
  adult: {
    label: "Adult: Erika (born 1990)",
    value: {
      givenName: "ERIKA",
      familyName: "MUSTERMANN",
      birthdate: "1990-05-12",
      nationality: "DE",
      streetAddress: "HEIDESTRASSE 17",
      locality: "KOELN",
      postalCode: "51147",
      country: "DE",
    },
  },
  minor: {
    label: "Minor: Max (born 2010)",
    value: {
      givenName: "MAX",
      familyName: "MUSTERMANN",
      birthdate: "2010-03-01",
      nationality: "DE",
      streetAddress: "HEIDESTRASSE 17",
      locality: "KOELN",
      postalCode: "51147",
      country: "DE",
    },
  },
};

export const emptyInput: PidInput = {
  givenName: "",
  familyName: "",
  birthdate: "",
  nationality: "",
  streetAddress: "",
  locality: "",
  postalCode: "",
  country: "",
};

export const AGE_THRESHOLDS = ["12", "14", "16", "18", "21", "65"] as const;

export function ageInYears(birthdate: string, today = new Date()): number {
  const [y, m, d] = birthdate.split("-").map(Number);
  let age = today.getFullYear() - y;
  const beforeBirthday = today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

/** Validates the form input. Returns a message per invalid field. */
export function validate(input: PidInput): Partial<Record<keyof PidInput, string>> {
  const errors: Partial<Record<keyof PidInput, string>> = {};
  for (const [key, value] of Object.entries(input) as [keyof PidInput, string][]) {
    if (!value.trim()) errors[key] = "Required";
  }
  if (input.birthdate && !/^\d{4}-\d{2}-\d{2}$/.test(input.birthdate)) {
    errors.birthdate = "Use YYYY-MM-DD";
  } else if (input.birthdate) {
    const age = ageInYears(input.birthdate);
    if (Number.isNaN(age) || age < 0 || age > 130) errors.birthdate = "Not a plausible birth date";
  }
  for (const key of ["nationality", "country"] as const) {
    if (input[key] && !/^[A-Za-z]{2}$/.test(input[key])) errors[key] = "Two-letter country code, e.g. DE";
  }
  return errors;
}

/**
 * Builds the claims of the `pid` credential type. The age flags are derived
 * from the birth date so they can never contradict it.
 */
export function toClaims(input: PidInput) {
  const age = ageInYears(input.birthdate);
  return {
    given_name: input.givenName.trim().toUpperCase(),
    family_name: input.familyName.trim().toUpperCase(),
    birthdate: input.birthdate,
    age_equal_or_over: Object.fromEntries(AGE_THRESHOLDS.map((t) => [t, age >= Number(t)])),
    nationalities: [input.nationality.trim().toUpperCase()],
    address: {
      street_address: input.streetAddress.trim(),
      locality: input.locality.trim(),
      postal_code: input.postalCode.trim(),
      country: input.country.trim().toUpperCase(),
    },
  };
}
