"use client";

import { useEffect, useRef, useState } from "react";
import { ageInYears, emptyInput, type PidInput, presets, validate } from "@/lib/pid";
import { Icon } from "./icon-mask";

type Offer = { session: string; uri: string; qr: string; expiresAt: string };
type Status = "active" | "fetched" | "completed" | "failed" | "expired";

const COUNTRIES: [string, string][] = [
  ["AT", "Austria"], ["BE", "Belgium"], ["BG", "Bulgaria"], ["HR", "Croatia"], ["CY", "Cyprus"],
  ["CZ", "Czechia"], ["DK", "Denmark"], ["EE", "Estonia"], ["FI", "Finland"], ["FR", "France"],
  ["DE", "Germany"], ["GR", "Greece"], ["HU", "Hungary"], ["IE", "Ireland"], ["IT", "Italy"],
  ["LV", "Latvia"], ["LT", "Lithuania"], ["LU", "Luxembourg"], ["MT", "Malta"], ["NL", "Netherlands"],
  ["PL", "Poland"], ["PT", "Portugal"], ["RO", "Romania"], ["SK", "Slovakia"], ["SI", "Slovenia"],
  ["ES", "Spain"], ["SE", "Sweden"],
];
const AGE_FLAGS = [12, 14, 16, 18, 21, 65];

const countryName = (code: string) => {
  const name = COUNTRIES.find(([c]) => c === code.toUpperCase())?.[1];
  return name ? `${name} (${code.toUpperCase()})` : code;
};
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());
const formatDate = (iso: string) => iso.split("-").reverse().join(".");

const statusText: Record<Status, string> = {
  active: "Waiting for your wallet…",
  fetched: "Issued: the PID is in the wallet.",
  completed: "Issued and accepted by the wallet.",
  failed: "The wallet reported an error.",
  expired: "The offer expired before it was scanned.",
};

type Step = 1 | 2 | 3;
const STEPS = ["Enter identity data", "Issue to wallet", "Done"];

function Stepper({ step }: { step: Step }) {
  return (
    <div className="progress">
      <p className="small">Step {step} of 3</p>
      <ol className="steps">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "current" : "todo";
          return (
            <li key={label} className={`step ${state}`} aria-current={state === "current" ? "step" : undefined}>
              <span className="num" aria-hidden="true">
                {state === "done" ? <Icon name="check" size={16} /> : n}
              </span>
              <span>
                {label}
                {state === "done" && <span className="visually-hidden"> (completed)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Aside() {
  return (
    <aside className="aside" aria-label="Information">
      <div className="notice">
        <h2>
          <Icon name="info" size={22} /> Test data only
        </h2>
        <p>
          Please don’t enter real personal data. Whatever you enter is issued as a test credential and works only with
          demo services.
        </p>
      </div>
      <section className="box">
        <h2>What you need</h2>
        <ul className="checks">
          <li>
            <Icon name="check" /> <span>An EUDI wallet app on your phone, e.g. Paradym</span>
          </li>
          <li>
            <Icon name="check" /> <span>About one minute</span>
          </li>
        </ul>
      </section>
      <section className="box">
        <h2>How it works</h2>
        <ol className="how">
          <li>
            <span className="badge" aria-hidden="true">1</span> <span>Enter identity data, or use quick fill</span>
          </li>
          <li>
            <span className="badge" aria-hidden="true">2</span> <span>Select “Issue to wallet” — a QR code appears</span>
          </li>
          <li>
            <span className="badge" aria-hidden="true">3</span> <span>Scan it with your wallet app and accept</span>
          </li>
        </ol>
      </section>
    </aside>
  );
}

function useCountdown(expiresAt: string | undefined, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt || !running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [expiresAt, running]);
  if (!expiresAt) return undefined;
  const left = Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000));
  return `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
}

export default function IssueForm() {
  const [input, setInput] = useState<PidInput>(presets.adult.value);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const [offer, setOffer] = useState<Offer>();
  const [status, setStatus] = useState<Status>("active");
  const [filled, setFilled] = useState<string>();
  const [doneAt, setDoneAt] = useState<Date>();

  const errors = validate(input);
  const age = !errors.birthdate && input.birthdate ? ageInYears(input.birthdate) : undefined;
  const done = status === "fetched" || status === "completed";
  const countdown = useCountdown(offer?.expiresAt, !!offer && status === "active");

  // Follow the session until the wallet has the credential or the offer expires.
  useEffect(() => {
    if (!offer) return;
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      try {
        const res = await fetch(`/api/offers/${offer.session}`, { cache: "no-store" });
        if (res.ok) {
          const body = (await res.json()) as { status: Status };
          setStatus(body.status);
          if (body.status === "fetched" || body.status === "completed") setDoneAt(new Date());
          if (body.status !== "active") return;
        }
      } catch {
        // Network hiccup: try again on the next tick.
      }
      if (Date.now() > Date.parse(offer.expiresAt)) {
        setStatus("expired");
        return;
      }
      setTimeout(poll, 2000);
    };
    void poll();
    return () => {
      stopped = true;
    };
  }, [offer]);

  async function issue() {
    setTouched(true);
    if (Object.keys(errors).length > 0) return;
    setSubmitting(true);
    setError(undefined);
    try {
      const res = await fetch("/api/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error ?? "Something went wrong");
        return;
      }
      setStatus("active");
      setDoneAt(undefined);
      setOffer(body as Offer);
    } catch {
      setError("Could not reach this app's server.");
    } finally {
      setSubmitting(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    void issue();
  }

  function fill(value: PidInput, message?: string) {
    setInput(value);
    setTouched(false);
    setError(undefined);
    setFilled(message);
  }

  const step: Step = !offer ? 1 : done ? 3 : 2;

  // The form, the QR code and the result replace each other in place. On a
  // phone the old scroll position would land below the new view (on "What you
  // need"), so bring the new view's heading to the top and move focus to it.
  const titleRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    const view = step === 2 ? scanRef.current : titleRef.current;
    if (!view) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    view.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    view.querySelector<HTMLElement>("h1, h2")?.focus({ preventScroll: true });
  }, [step]);
  const fullName = `${titleCase(input.givenName)} ${titleCase(input.familyName)}`;
  const address = `${titleCase(input.streetAddress)}, ${input.postalCode} ${titleCase(input.locality)}, ${countryName(input.country)}`;
  const flagList = age === undefined ? [] : AGE_FLAGS.map((t) => ({ t, yes: age >= t }));
  const flagSummary = flagList.filter((f) => f.yes).map((f) => `${f.t}+`).join(", ");
  const flagNo = flagList.filter((f) => !f.yes).map((f) => `${f.t}+`).join(", ");

  return (
    <>
      <div className="content">
        <div className="main">
          <div className="title" ref={titleRef}>
            {done && (
              <span className="big-check" aria-hidden="true">
                <Icon name="check" size={36} />
              </span>
            )}
            <h1 tabIndex={-1}>
              {done ? "Your test ID is in your wallet." : "Issue a test ID to your wallet."}
            </h1>
            <p className="lead">
              {done
                ? `Your wallet accepted the test identity for ${fullName}${doneAt ? ` at ${doneAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}. You can now use it with demo services that accept the EU Digital Identity Wallet.`
                : "Create a test identity (PID) and send it to your EU Digital Identity Wallet. You can then use it to try services that accept the wallet."}
            </p>
          </div>
          <Stepper step={step} />
          {offer ? (
            <div aria-live="polite">
              {done ? (
                <>
                  <p className="alert" role="status">
                    <Icon name="check-circle" size={22} />
                    Issued successfully. The offer code is now used up and can’t be scanned again.
                  </p>
                  <h2 className="h2 spaced">Issued data</h2>
                  <dl className="summary">
                    <dt>Given name</dt>
                    <dd>{titleCase(input.givenName)}</dd>
                    <dt>Family name</dt>
                    <dd>{titleCase(input.familyName)}</dd>
                    <dt>Birth date</dt>
                    <dd>{formatDate(input.birthdate)}</dd>
                    <dt>Nationality</dt>
                    <dd>{countryName(input.nationality)}</dd>
                    <dt>Address</dt>
                    <dd>{address}</dd>
                    <dt>Age flags</dt>
                    <dd>
                      {flagSummary}
                      {flagNo && ` · not ${flagNo.split(", ").join(", ")}`}
                    </dd>
                  </dl>
                  <div className="actions">
                    <button type="button" className="btn secondary" onClick={() => setOffer(undefined)}>
                      <Icon name="reset" /> Issue another test ID
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="recap">
                    <Icon name="user" size={22} />
                    <div>
                      <p className="recap-name">
                        {fullName} · born {formatDate(input.birthdate)}
                      </p>
                      <p className="small">
                        {countryName(input.nationality).replace(/ \(.*/, "")} · {address}
                        {flagSummary && ` · age flags ${flagSummary}`}
                      </p>
                    </div>
                    <button type="button" className="link" onClick={() => setOffer(undefined)}>
                      Edit data
                    </button>
                  </div>
                  <section className="scan" aria-labelledby="scan-title" ref={scanRef}>
                    <h2 id="scan-title" className="h2" tabIndex={-1}>
                      Scan the code with your wallet
                    </h2>
                    <div className="scan-body">
                      <figure className="qr">
                        {status === "active" ? (
                          // eslint-disable-next-line @next/next/no-img-element -- data URL from the server
                          <img src={offer.qr} alt="QR code with the credential offer for your wallet" />
                        ) : (
                          <div className="qr-void">No active code</div>
                        )}
                        <figcaption className="small">QR code: test ID offer for your wallet</figcaption>
                      </figure>
                      <div className="scan-side">
                        <div className="validity">
                          <Icon name="clock" size={24} />
                          <div>
                            <p className="strong">Single use</p>
                            <p className="small">
                              Scan it once, with the wallet you want to use. Don’t open or share the code beforehand.
                            </p>
                          </div>
                          {status === "active" && (
                            <div className="expires">
                              <span className="small">Expires in</span>
                              <span className="timer">{countdown}</span>
                            </div>
                          )}
                        </div>
                        <ol className="how-steps">
                          <li>
                            <span className="num filled" aria-hidden="true">1</span>
                            <div><p className="strong">Open your wallet app</p><p className="small">For example Paradym.</p></div>
                          </li>
                          <li>
                            <span className="num filled" aria-hidden="true">2</span>
                            <div><p className="strong">Scan this QR code</p><p className="small">Use the scan function inside the wallet.</p></div>
                          </li>
                          <li>
                            <span className="num filled" aria-hidden="true">3</span>
                            <div><p className="strong">Accept the test ID</p><p className="small">Check the data shown in your wallet, then accept.</p></div>
                          </li>
                        </ol>
                        <p className={`wait ${status === "failed" || status === "expired" ? "bad" : ""}`}>
                          {status === "active" && <span className="spinner" aria-hidden="true" />}
                          {statusText[status]}
                        </p>
                      </div>
                    </div>
                    <div className="scan-links">
                      {status === "active" && (
                        <a className="link" href={offer.uri}>
                          <Icon name="phone" /> Wallet on this device? Open offer
                        </a>
                      )}
                      <button type="button" className="link" onClick={() => void issue()} disabled={submitting}>
                        <Icon name="reset" /> Create a new code
                      </button>
                    </div>
                    {error && (
                      <p className="error" role="alert">
                        {error}
                      </p>
                    )}
                  </section>
                </>
              )}
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <div className="section-head">
                <h2 className="h2">Identity data</h2>
                <p className="small">All fields are required.</p>
              </div>
              <div className="quick">
                <p className="strong">Quick fill</p>
                <p>Fill the form with a ready-made test person. You can still edit every field.</p>
                <div className="quick-actions">
                  {(Object.entries(presets) as [keyof typeof presets, (typeof presets)[keyof typeof presets]][]).map(
                    ([key, preset]) => (
                      <button
                        key={key}
                        type="button"
                        className="btn secondary"
                        onClick={() =>
                          fill(
                            preset.value,
                            `Filled with test person ${titleCase(preset.value.givenName)} ${titleCase(preset.value.familyName)} (${key}), born ${formatDate(preset.value.birthdate)}.`,
                          )
                        }
                      >
                        <Icon name="user" /> Fill {key === "adult" ? "Adult" : "Minor"}
                      </button>
                    ),
                  )}
                  <p className="filled" role="status">
                    {filled && (
                      <>
                        <Icon name="check" /> {filled}
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div className="row">
                <Field id="givenName" label="Given name" input={input} setInput={setInput} errors={touched ? errors : {}} />
                <Field id="familyName" label="Family name" input={input} setInput={setInput} errors={touched ? errors : {}} />
              </div>
              <div className="row">
                <Field id="birthdate" label="Birth date" type="date" hint="Use the date picker or type the date" input={input} setInput={setInput} errors={touched ? errors : {}} />
                <Field id="nationality" label="Nationality" select hint="Choose from the list" input={input} setInput={setInput} errors={touched ? errors : {}} />
              </div>
              <h3 className="h3">Address</h3>
              <div className="row">
                <Field id="streetAddress" label="Street and house number" input={input} setInput={setInput} errors={touched ? errors : {}} />
              </div>
              <div className="row address">
                <Field id="postalCode" label="Postcode" input={input} setInput={setInput} errors={touched ? errors : {}} />
                <Field id="locality" label="City" input={input} setInput={setInput} errors={touched ? errors : {}} />
                <Field id="country" label="Country" select input={input} setInput={setInput} errors={touched ? errors : {}} />
              </div>
              <section className="flags-box" aria-labelledby="flags-title">
                <div className="flags-head">
                  <h3 id="flags-title">
                    <Icon name="lock" size={18} /> Age flags — set automatically
                  </h3>
                  {age !== undefined && <p>Age on issue date: {age}</p>}
                </div>
                <p>
                  Derived from the birth date when the ID is issued. You don’t need to set them, and they can’t be
                  edited here.
                </p>
                {age === undefined ? (
                  <p className="small">Enter a valid birth date to see the flags.</p>
                ) : (
                  <ul className="flags">
                    {flagList.map(({ t, yes }) => (
                      <li key={t} className={yes ? "yes" : "no"}>
                        <span className="flag-head">
                          <Icon name={yes ? "check-circle" : "minus-circle"} /> {t}+
                        </span>
                        <span>{yes ? "Yes" : "No"}</span>
                        <code>age_over_{t}</code>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="actions">
                <button type="submit" className="btn primary" disabled={submitting}>
                  {submitting ? "Creating offer…" : "Issue to wallet"} {!submitting && <Icon name="arrow" />}
                </button>
                <button type="button" className="btn text" onClick={() => fill(emptyInput)}>
                  <Icon name="reset" /> Reset form
                </button>
              </div>
            </form>
          )}
        </div>
        <Aside />
      </div>
    </>
  );
}

function Field({
  id, label, type, select, hint, input, setInput, errors,
}: {
  id: keyof PidInput;
  label: string;
  type?: string;
  select?: boolean;
  hint?: string;
  input: PidInput;
  setInput: (v: PidInput) => void;
  errors: Partial<Record<keyof PidInput, string>>;
}) {
  const err = errors[id];
  const describedBy = [hint && `${id}-hint`, err && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const common = {
    id,
    name: id,
    value: input[id],
    "aria-invalid": err ? true : undefined,
    "aria-describedby": describedBy,
  };
  return (
    <div className={`field ${err ? "invalid" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
      {err && <span id={`${id}-error`} className="field-error"><strong>Error:</strong> {err}</span>}
      {select ? (
        <span className="select">
          <select {...common} onChange={(e) => setInput({ ...input, [id]: e.target.value })}>
            <option value="">Select…</option>
            {COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>{`${name} (${code})`}</option>
            ))}
          </select>
          <Icon name="chevron-down" />
        </span>
      ) : (
        <input {...common} type={type ?? "text"} autoComplete="off" onChange={(e) => setInput({ ...input, [id]: e.target.value })} />
      )}
    </div>
  );
}
