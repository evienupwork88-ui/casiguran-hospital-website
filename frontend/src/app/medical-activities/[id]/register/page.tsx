"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Script from "next/script";
import { PublicShell } from "@/components/public/site-shell";
import {
  getPublicMedicalActivity,
  submitMedicalActivityRegistration,
  type MedicalActivity,
  type RegistrationInput,
} from "@/lib/api/medical-activities";
import { getPublicSettings } from "@/lib/api/settings";

const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const isProduction = process.env.NODE_ENV === "production";

const initialForm = {
  firstName: "",
  middleName: "",
  lastName: "",
  nameExtension: "",
  dateOfBirth: "",
  sex: "" as RegistrationInput["sex"] | "",
  address: "",
  contactNumber: "",
  email: "",
  emailConsent: false,
  reason: "",
  medicalConcern: "",
  eligibilityConfirmed: true as const,
  privacyAcknowledged: false,
  website: "",
};

type TurnstileWidgetOptions = {
  sitekey: string;
  action: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileWidgetOptions) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

function calculateAge(value: string): number | null {
  if (!value) return null;
  const birth = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(birth.getTime()) || birth > new Date()) return null;
  const today = new Date();
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  if (today.getUTCMonth() < birth.getUTCMonth() || (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
}

export default function MedicalActivityRegistrationPage() {
  const { id } = useParams<{ id: string }>();
  const [activity, setActivity] = useState<MedicalActivity | null>(null);
  const [facebookUrl, setFacebookUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(initialForm);
  const [patientType, setPatientType] = useState<"new" | "previously_seen" | "">("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [reference, setReference] = useState("");
  const [emailNotification, setEmailNotification] = useState<"accepted" | "not_sent" | "not_requested" | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileError, setTurnstileError] = useState("");
  const [turnstileScriptReady, setTurnstileScriptReady] = useState(false);
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const age = useMemo(() => calculateAge(form.dateOfBirth), [form.dateOfBirth]);

  const initializeTurnstile = useCallback(() => {
    if (!turnstileSiteKey || !turnstileContainerRef.current || !window.turnstile || turnstileWidgetIdRef.current) return;
    turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
      sitekey: turnstileSiteKey,
      action: "medical_registration",
      callback: (token) => {
        setTurnstileToken(token);
        setTurnstileError("");
      },
      "expired-callback": () => {
        setTurnstileToken("");
        setTurnstileError("The security check expired. Please complete it again.");
      },
      "error-callback": () => {
        setTurnstileToken("");
        setTurnstileError("Security verification is unavailable. Please try again later.");
      },
    });
  }, []);

  useEffect(() => {
    if (patientType !== "new" || !turnstileSiteKey || !turnstileScriptReady) return;

    initializeTurnstile();
    return () => {
      const widgetId = turnstileWidgetIdRef.current;
      if (widgetId) window.turnstile?.remove(widgetId);
      turnstileWidgetIdRef.current = null;
    };
  }, [initializeTurnstile, patientType, turnstileScriptReady]);

  const resetTurnstile = useCallback(() => {
    setTurnstileToken("");
    if (turnstileWidgetIdRef.current) window.turnstile?.reset(turnstileWidgetIdRef.current);
  }, []);

  useEffect(() => {
    getPublicMedicalActivity(id).then(setActivity).catch((err: unknown) => {
      setLoadError(err instanceof Error ? err.message : "This activity is unavailable.");
    });
    getPublicSettings().then((settings) => setFacebookUrl(settings.facebookUrl)).catch(() => setFacebookUrl(null));
  }, [id]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    setIsSubmitting(true);
    try {
      if (!form.privacyAcknowledged) {
        setSubmitError("Please read and acknowledge the privacy notice.");
        return;
      }
      if (isProduction && !turnstileSiteKey) {
        setSubmitError("Security verification is not configured. Please contact the hospital.");
        return;
      }
      if (turnstileSiteKey && !turnstileToken) {
        setSubmitError("Please complete the security check.");
        return;
      }

      try {
        const result = await submitMedicalActivityRegistration(id, {
          ...form,
          sex: form.sex as RegistrationInput["sex"],
          email: form.email.trim() || undefined,
          reason: form.reason.trim() || undefined,
          medicalConcern: form.medicalConcern.trim() || undefined,
          privacyAcknowledged: true,
          turnstileToken: turnstileSiteKey ? turnstileToken : undefined,
        });
        setReference(result.reference);
        setEmailNotification(result.emailNotification);
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : "Unable to submit registration.");
      }
    } finally {
      setIsSubmitting(false);
      resetTurnstile();
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    void submit(event);
  }

  function showTurnstileScriptError() {
    setTurnstileError("Security verification is unavailable. Please try again later.");
  }

  const turnstileDisabled = (isProduction && !turnstileSiteKey) || (Boolean(turnstileSiteKey) && !turnstileToken);

  const turnstileWidget = turnstileSiteKey ? (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setTurnstileScriptReady(true)}
        onError={showTurnstileScriptError}
      />
      <div ref={turnstileContainerRef} data-action="medical_registration" />
      {turnstileError ? <p role="alert" className="mt-2 text-sm text-red-700">{turnstileError}</p> : null}
    </>
  ) : isProduction ? (
    <p role="alert" className="text-sm text-red-700">Security verification is not configured. Please contact the hospital.</p>
  ) : null;

  const registrationAvailable = activity?.registrationStatus === "registration_open";

  return (
    <PublicShell title="Medical Activity Registration" subtitle={activity?.title ?? "Register for a hospital medical activity."}>
      <section className="px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
        <div className="mx-auto max-w-3xl space-y-5">
          {loadError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">{loadError}</p>
            : !activity ? <p role="status" className="rounded-xl border bg-white p-5 text-slate-600">Loading activity...</p>
              : reference ? (
                <section role="status" className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Registration submitted</p>
                  <h2 className="mt-2 text-2xl font-semibold text-slate-900">Awaiting hospital verification</h2>
                  <p className="mt-3 leading-6 text-slate-700">Submitting a registration does not mean you have secured a confirmed slot. The hospital will review your information.</p>
                  <p className="mt-5 text-sm font-semibold text-slate-800">Save this private registration reference:</p>
                  <p className="mt-2 break-all rounded-xl bg-violet-50 p-4 font-mono text-lg font-bold tracking-wide text-violet-950">{reference}</p>
                  <p className="mt-2 text-xs text-slate-600">Keep this number private. Use it on the Medical Activities page to check your status.</p>
                  <p className="mt-4 text-sm text-slate-700">
                    {emailNotification === "accepted" ? "The email service accepted your notification request; delivery is not guaranteed." : emailNotification === "not_sent" ? "We could not submit an email notification. Keep your reference and check your status online." : "No email notification was requested. Keep your reference and check your status online."}
                  </p>
                  <Link href="/medical-activities" className="mt-6 inline-flex rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-800">Return to Medical Activities</Link>
                </section>
              ) : !registrationAvailable ? (
                <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
                  <h2 className="text-xl font-semibold text-slate-900">Registration is not available</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-700">
                    {activity.registrationStatus === "temporarily_unavailable"
                      ? "Online registration is temporarily unavailable because encrypted patient-record storage is not configured."
                      : activity.registrationStatus === "fully_booked" ? "This activity has reached its current registration capacity."
                        : "The registration period for this activity is closed or has not opened yet."}
                  </p>
                  <Link href="/medical-activities" className="mt-5 inline-flex text-sm font-semibold text-violet-700 hover:underline">Back to activities</Link>
                </section>
              ) : (
                <>
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
                    <h2 className="font-bold">Important reminder</h2>
                    <p className="mt-2">Online registration is intended for first-time patients only.</p>
                    <p className="mt-2">If you have previously consulted at Casiguran District Hospital for the same medical condition and require a follow-up consultation, you do not need to register online.</p>
                    <p className="mt-2">Please contact Casiguran District Hospital for assistance regarding your follow-up consultation.</p>
                    <p className="mt-2 font-medium">The hospital is not connected to its patient database through this website. Staff must verify eligibility manually.</p>
                  </div>

                  <fieldset className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm">
                    <legend className="px-2 text-sm font-semibold text-slate-900">Patient eligibility</legend>
                    <label className="flex items-start gap-3 py-2 text-sm text-slate-700">
                      <input type="radio" name="patientType" required checked={patientType === "new"} onChange={() => setPatientType("new")} className="mt-1" />
                      <span>Yes, I am a new patient for this medical service.</span>
                    </label>
                    <label className="flex items-start gap-3 py-2 text-sm text-slate-700">
                      <input type="radio" name="patientType" required checked={patientType === "previously_seen"} onChange={() => {
                        setTurnstileToken("");
                        setPatientType("previously_seen");
                      }} className="mt-1" />
                      <span>No, I have previously consulted at CDH.</span>
                    </label>
                    {patientType === "previously_seen" ? (
                      <div role="status" className="mt-3 rounded-lg bg-violet-50 p-4 text-sm text-violet-950">
                        <p>Please do not continue with this public registration. Contact the hospital for follow-up assistance.</p>
                        {facebookUrl ? (
                          <a href={facebookUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white hover:bg-violet-800">
                            Contact CDH on Facebook
                          </a>
                        ) : (
                          <p className="mt-3">The official Facebook link is not currently available. Please use the <Link href="/contact" className="font-semibold underline">Contact page</Link>.</p>
                        )}
                      </div>
                    ) : null}
                  </fieldset>

                  {patientType === "new" ? (
                    <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
                      <div>
                        <h2 className="text-xl font-semibold text-slate-900">Patient registration</h2>
                        <p className="mt-1 text-sm text-slate-600">All required information is checked by hospital staff before confirmation.</p>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block text-sm font-medium text-slate-700">Last name
                          <input required maxLength={100} autoComplete="family-name" value={form.lastName} onChange={(event) => setForm((value) => ({ ...value, lastName: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                        </label>
                        <label className="block text-sm font-medium text-slate-700">First name
                          <input required maxLength={100} autoComplete="given-name" value={form.firstName} onChange={(event) => setForm((value) => ({ ...value, firstName: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                        </label>
                        <label className="block text-sm font-medium text-slate-700">Middle name <span className="font-normal text-slate-500">(optional)</span>
                          <input maxLength={100} autoComplete="additional-name" value={form.middleName} onChange={(event) => setForm((value) => ({ ...value, middleName: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                        </label>
                        <label className="block text-sm font-medium text-slate-700">Name extension <span className="font-normal text-slate-500">(optional, e.g. Jr., III)</span>
                          <input maxLength={20} autoComplete="honorific-suffix" value={form.nameExtension} onChange={(event) => setForm((value) => ({ ...value, nameExtension: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                        </label>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block text-sm font-medium text-slate-700">Date of birth
                          <input required type="date" max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={(event) => setForm((value) => ({ ...value, dateOfBirth: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                        </label>
                        <label className="block text-sm font-medium text-slate-700">Age
                          <input readOnly value={age === null ? "" : age} placeholder="Calculated from date of birth" className="mt-1 w-full rounded-lg border bg-slate-50 px-3 py-2.5" />
                        </label>
                      </div>
                      <label className="block text-sm font-medium text-slate-700">Sex
                        <select required value={form.sex} onChange={(event) => setForm((value) => ({ ...value, sex: event.target.value as typeof form.sex }))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5">
                          <option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="intersex">Intersex</option><option value="prefer_not_to_say">Prefer not to say</option>
                        </select>
                      </label>
                      <label className="block text-sm font-medium text-slate-700">Complete address
                        <textarea required maxLength={500} rows={2} autoComplete="street-address" value={form.address} onChange={(event) => setForm((value) => ({ ...value, address: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                      </label>
                      <label className="block text-sm font-medium text-slate-700">Contact number
                        <input required type="tel" maxLength={30} autoComplete="tel" value={form.contactNumber} onChange={(event) => setForm((value) => ({ ...value, contactNumber: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                      </label>
                      <label className="block text-sm font-medium text-slate-700">Email address <span className="font-normal text-slate-500">(optional)</span>
                        <input type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(event) => setForm((value) => ({ ...value, email: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                      </label>
                      <label className="flex items-start gap-3 text-sm text-slate-700">
                        <input type="checkbox" checked={form.emailConsent} disabled={!form.email.trim()} onChange={(event) => setForm((value) => ({ ...value, emailConsent: event.target.checked }))} className="mt-1" />
                        <span>I consent to receive registration status emails at the address above. Email delivery is not guaranteed.</span>
                      </label>
                      <label className="block text-sm font-medium text-slate-700">Reason for consultation <span className="font-normal text-slate-500">(optional)</span>
                        <textarea maxLength={500} rows={2} value={form.reason} onChange={(event) => setForm((value) => ({ ...value, reason: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                      </label>
                      <label className="block text-sm font-medium text-slate-700">Relevant medical concern <span className="font-normal text-slate-500">(optional; share only what is needed)</span>
                        <textarea maxLength={1000} rows={3} value={form.medicalConcern} onChange={(event) => setForm((value) => ({ ...value, medicalConcern: event.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2.5" />
                      </label>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                        <h3 className="font-semibold text-slate-900">Privacy notice</h3>
                        <p className="mt-1">The information above is encrypted before storage and is available only to authorized Admin and Editor accounts. It will be kept permanently as part of the hospital’s patient registration records for future follow-up. The hospital’s staff will verify your eligibility and registration. Do not provide emergency details or unnecessary medical information here.</p>
                        <p className="mt-2">The website does not connect to CDH’s existing patient records. The declaration is not an automatic medical-history check.</p>
                      </div>
                      <label className="flex items-start gap-3 text-sm text-slate-700">
                        <input type="checkbox" required checked={form.privacyAcknowledged} onChange={(event) => setForm((value) => ({ ...value, privacyAcknowledged: event.target.checked }))} className="mt-1" />
                        <span>I have read and acknowledge the privacy notice and consent to submit these details for this activity.</span>
                      </label>
                      <label className="sr-only" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(event) => setForm((value) => ({ ...value, website: event.target.value }))} /></label>
                      {turnstileWidget}
                      {submitError ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{submitError}</p> : null}
                      <button type="submit" disabled={isSubmitting || turnstileDisabled} className="w-full rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60 sm:w-auto">{isSubmitting ? "Submitting..." : "Submit for verification"}</button>
                      <p className="text-xs leading-5 text-slate-500">Submitting is not a confirmation. Hospital staff must approve your registration before a slot is secured.</p>
                    </form>
                  ) : null}
                </>
              )}
        </div>
      </section>
    </PublicShell>
  );
}
