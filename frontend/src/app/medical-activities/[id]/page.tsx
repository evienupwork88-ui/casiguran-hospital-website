"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, UserRound } from "lucide-react";
import { PublicShell } from "@/components/public/site-shell";
import { getPublicMedicalActivity, type MedicalActivity } from "@/lib/api/medical-activities";

export default function MedicalActivityDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [activity, setActivity] = useState<MedicalActivity | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getPublicMedicalActivity(id).then(setActivity).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Medical activity not found.");
    });
  }, [id]);

  return (
    <PublicShell title={activity?.title ?? "Medical Activity"} subtitle="Activity details from Casiguran District Hospital.">
      <section className="px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
        {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">{error}</p>
          : !activity ? <p role="status" className="rounded-xl border bg-white p-6 text-slate-600">Loading activity details...</p>
            : <article className="mx-auto max-w-4xl rounded-2xl border border-violet-200 bg-white p-6 shadow-sm sm:p-8">
              <p className="whitespace-pre-line text-base leading-7 text-slate-700">{activity.description}</p>
              <div className="mt-6 grid gap-4 rounded-xl bg-violet-50 p-4 sm:grid-cols-2">
                <p className="flex items-center gap-2 text-sm text-slate-800"><CalendarDays size={18} className="text-violet-700" />{new Date(`${activity.activityDate}T12:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "long" })}</p>
                {activity.assignedSpecialist ? <p className="flex items-center gap-2 text-sm text-slate-800"><UserRound size={18} className="text-violet-700" />{activity.assignedSpecialist}</p> : null}
              </div>
              {activity.registrationStatus === "temporarily_unavailable" ? <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Online registration is temporarily unavailable because encrypted patient-record storage is not configured.</p> : null}
              {activity.registrationStatus === "registration_open" ? (
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <Link href={`/medical-activities/${activity.id}/register`} className="inline-flex min-h-11 items-center rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-800">Register for this activity</Link>
                  <span className="text-sm text-slate-600">{activity.remainingSlots} new-patient slots remaining</span>
                </div>
              ) : <p className="mt-6 text-sm font-semibold text-slate-600">Registration is not currently available.</p>}
              <Link href="/medical-activities" className="mt-8 inline-flex text-sm font-semibold text-violet-700 hover:underline">← Back to medical activities</Link>
            </article>}
      </section>
    </PublicShell>
  );
}
