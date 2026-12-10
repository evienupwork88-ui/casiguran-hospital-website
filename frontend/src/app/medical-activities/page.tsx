"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, ClipboardList } from "lucide-react";
import { PublicShell } from "@/components/public/site-shell";
import { checkMedicalRegistrationStatus, getPublicMedicalActivities, type MedicalActivity } from "@/lib/api/medical-activities";

const statusLabels: Record<MedicalActivity["registrationStatus"], string> = {
  registration_open: "Registration Open",
  fully_booked: "Fully Booked",
  registration_closed: "Registration Closed",
  upcoming: "Upcoming",
  temporarily_unavailable: "Registration Temporarily Paused",
};

function formatActivityDate(value: string) {
  return new Date(`${value}T12:00:00+08:00`).toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function statusStyle(status: MedicalActivity["registrationStatus"]) {
  if (status === "registration_open") return "bg-emerald-100 text-emerald-800";
  if (status === "fully_booked") return "bg-amber-100 text-amber-900";
  return "bg-slate-100 text-slate-700";
}

export default function MedicalActivitiesPage() {
  const [activities, setActivities] = useState<MedicalActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [statusResult, setStatusResult] = useState<Awaited<ReturnType<typeof checkMedicalRegistrationStatus>> | null>(null);
  const [statusError, setStatusError] = useState("");
  const [checkingStatus, setCheckingStatus] = useState(false);

  useEffect(() => {
    getPublicMedicalActivities().then(setActivities).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Medical activities are temporarily unavailable.");
    }).finally(() => setIsLoading(false));
  }, []);

  async function checkStatus(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCheckingStatus(true);
    setStatusError("");
    setStatusResult(null);
    try {
      setStatusResult(await checkMedicalRegistrationStatus(reference.trim()));
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Unable to check registration status.");
    } finally {
      setCheckingStatus(false);
    }
  }

  return (
    <PublicShell title="Medical Activities" subtitle="View upcoming medical activities and registration information.">
      <section className="space-y-8 px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
        <div>
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-100 text-violet-700"><CalendarDays size={21} /></span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-700">Hospital programs</p>
              <h2 className="text-2xl font-semibold text-slate-900">Available activities</h2>
            </div>
          </div>
          {isLoading ? <p role="status" className="rounded-xl border bg-white p-6 text-slate-600">Loading medical activities...</p>
            : error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">{error}</p>
              : activities.length === 0 ? <p className="rounded-xl border border-dashed border-violet-200 bg-white p-8 text-center text-slate-600">There are no published medical activities at this time. Please check again later.</p>
                : <div className="grid gap-5 lg:grid-cols-2">
                  {activities.map((activity) => (
                    <article key={activity.id} className="flex flex-col overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-sm">
                      <div className="border-b border-violet-100 bg-violet-50/70 p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <h3 className="max-w-xl text-xl font-semibold text-slate-900">{activity.title}</h3>
                          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(activity.registrationStatus)}`}>
                            {statusLabels[activity.registrationStatus]}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <p className="whitespace-pre-line text-sm leading-6 text-slate-700">{activity.description}</p>
                        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                          <div><dt className="font-semibold text-slate-500">Activity date</dt><dd className="mt-1 text-slate-900">{formatActivityDate(activity.activityDate)}</dd></div>
                          {activity.assignedSpecialist ? <div><dt className="font-semibold text-slate-500">Specialist</dt><dd className="mt-1 text-slate-900">{activity.assignedSpecialist}</dd></div> : null}
                          {activity.registrationStatus === "registration_open" ? <div><dt className="font-semibold text-slate-500">Availability</dt><dd className="mt-1 text-slate-900">{activity.remainingSlots} slots remaining</dd></div> : null}
                        </dl>
                        {activity.registrationStatus === "temporarily_unavailable" ? (
                          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                            Online registration is temporarily unavailable because encrypted patient-record storage is not configured.
                          </p>
                        ) : null}
                        {activity.registrationStatus === "registration_open" ? (
                          <Link href={`/medical-activities/${activity.id}/register`} className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800">
                            Register for this activity <ArrowRight size={16} />
                          </Link>
                        ) : (
                          <Link href={`/medical-activities/${activity.id}`} className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-300 px-4 py-2.5 text-sm font-semibold text-violet-800 transition hover:bg-violet-50">
                            View activity details <ArrowRight size={16} />
                          </Link>
                        )}
                      </div>
                    </article>
                  ))}
                </div>}
        </div>

        <section aria-labelledby="registration-status-heading" className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700"><ClipboardList size={20} /></span>
            <div>
              <h2 id="registration-status-heading" className="text-xl font-semibold text-slate-900">Check registration status</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">Use your private registration reference. The lookup does not display personal information.</p>
            </div>
          </div>
          <form onSubmit={(event) => void checkStatus(event)} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="registration-reference">Registration reference number</label>
            <input id="registration-reference" required minLength={20} maxLength={100} value={reference} onChange={(event) => setReference(event.target.value)} placeholder="CDH-..." className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-violet-500" />
            <button type="submit" disabled={checkingStatus} className="rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{checkingStatus ? "Checking..." : "Check status"}</button>
          </form>
          {statusError ? <p role="alert" className="mt-3 text-sm text-red-700">{statusError}</p> : null}
          {statusResult ? (
            <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
              <p className="flex items-center gap-2 font-semibold"><CheckCircle2 size={17} />{statusResult.status.replaceAll("_", " ")}</p>
              <p className="mt-2">{statusResult.activityTitle} · {statusResult.activityDate ? formatActivityDate(statusResult.activityDate) : "Date not available"}</p>
              {statusResult.declineReason ? <p className="mt-2">Reason: {statusResult.declineReason.replaceAll("_", " ")}</p> : null}
              {statusResult.status === "approved" ? <p className="mt-2 font-medium">Please present your reference number during the activity.</p> : null}
            </div>
          ) : null}
        </section>
      </section>
    </PublicShell>
  );
}
