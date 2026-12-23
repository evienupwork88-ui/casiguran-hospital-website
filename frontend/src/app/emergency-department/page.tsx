"use client";

import { CreditedImage } from "@/components/public/credited-image";

import { useEffect, useState } from "react";
import { CalendarDays, ClipboardList, Stethoscope } from "lucide-react";
import Link from "next/link";
import { PublicShell } from "@/components/public/site-shell";
import {
  getPublicEmergencyDepartment,
  getPublicEmergencyDepartmentOccupancy,
  type EmergencyDepartmentContent,
} from "@/lib/api/emergency-department";

export default function EmergencyDepartmentPage() {
  const [content, setContent] = useState<EmergencyDepartmentContent | null>(null);
  const [occupiedBeds, setOccupiedBeds] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadPage() {
      try {
        const data = await getPublicEmergencyDepartment();
        if (active) {
          setContent(data);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to load Emergency Department information.");
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadPage();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    let timer: number;

    async function refreshOccupancy() {
      try {
        const data = await getPublicEmergencyDepartmentOccupancy();
        if (active) {
          setOccupiedBeds(data.occupiedBeds);
        }
      } catch {
        if (active) {
          setOccupiedBeds(null);
        }
      } finally {
        if (active) timer = window.setTimeout(() => void refreshOccupancy(), 30_000);
      }
    }

    void refreshOccupancy();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const occupancyStatus = occupiedBeds === null
    ? {
        label: "Occupancy unavailable",
        message: "Live ER occupancy could not be verified. Please contact the Emergency Department directly.",
        panelClass: "border-slate-300 bg-slate-50 text-slate-800",
        lightClass: "bg-slate-400",
      }
    : occupiedBeds >= 3
    ? {
        label: "Critical",
        message: "All 3 ER beds are occupied or the unit is over capacity.",
        panelClass: "border-red-300 bg-gradient-to-r from-red-50 via-rose-50 to-white text-red-950 shadow-[0_10px_35px_rgba(220,38,38,0.12)]",
        lightClass: "bg-red-600",
      }
    : occupiedBeds === 2
      ? {
          label: "Near capacity",
          message: "2 of 3 ER beds are occupied.",
          panelClass: "border-amber-300 bg-amber-50 text-amber-950",
          lightClass: "bg-amber-500 motion-safe:animate-pulse",
        }
      : {
          label: "Normal operations",
          message: `${occupiedBeds} of 3 ER beds occupied.`,
          panelClass: "border-emerald-300 bg-emerald-50 text-emerald-950",
          lightClass: "bg-emerald-600 motion-safe:animate-pulse",
        };

  return (
    <PublicShell title={content?.title || "Emergency Department"} heroImages={content?.coverImages.map((image) => image.url)}>
      <section className="w-full px-5 py-8 sm:px-8 md:py-12 lg:px-12">
        {isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-600">Loading Emergency Department information...</div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-red-800">
            <p className="font-semibold">Emergency Department information is temporarily unavailable.</p>
            <p className="mt-2 text-sm">{error}</p>
          </div>
        ) : content ? (
          <div className="space-y-10">
            <section role="status" aria-live="polite" className={`overflow-hidden rounded-2xl border p-5 sm:p-6 ${occupancyStatus.panelClass}`}>
              {occupiedBeds === null ? (
                <div className="flex items-center gap-4">
                  <span aria-hidden="true" className={`h-5 w-5 shrink-0 rounded-full ring-4 ring-white/70 ${occupancyStatus.lightClass}`} />
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wide">{occupancyStatus.label}</p>
                    <p className="mt-1 text-sm">{occupancyStatus.message}</p>
                    <p className="mt-1 text-xs opacity-80">Patient names and personal details are not displayed.</p>
                  </div>
                </div>
              ) : occupiedBeds >= 3 ? (
                <div className="flex flex-wrap items-center gap-5 sm:gap-6">
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center sm:h-20 sm:w-20" aria-hidden="true">
                    <span className="er-status-beacon-wave absolute h-8 w-8 rounded-full bg-red-500/40" />
                    <span className="er-status-beacon-wave er-status-beacon-wave-delayed absolute h-8 w-8 rounded-full bg-red-500/35" />
                    <span className="er-status-beacon-core relative h-7 w-7 rounded-full border-4 border-white bg-red-600 sm:h-9 sm:w-9" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold uppercase tracking-[0.18em] text-red-700">Emergency room · Live capacity</p>
                      <span className="rounded-full bg-red-700 px-2.5 py-1 text-[0.65rem] font-extrabold uppercase tracking-wider text-white">Critical</span>
                    </div>
                    <h2 className="mt-1 text-xl font-extrabold tracking-tight text-red-950 sm:text-2xl">ER at capacity</h2>
                    <p className="mt-1 text-sm text-red-900">{occupancyStatus.message}</p>
                  </div>
                  <div className="flex min-w-32 items-baseline gap-1 rounded-xl border border-red-200 bg-white/80 px-4 py-2 shadow-sm">
                    <span className="text-3xl font-black tabular-nums text-red-700">{occupiedBeds}</span>
                    <span className="text-sm font-semibold text-red-900">/ 3 beds</span>
                  </div>
                  <div className="flex w-full flex-wrap justify-between gap-2 border-t border-red-200/80 pt-3 text-xs text-red-800">
                    <span>Count-only ER Sheet sync · Website refreshes every 30 seconds</span>
                    <span className="font-bold uppercase tracking-wider">Immediate attention required</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-4">
                  <span aria-hidden="true" className={`h-5 w-5 shrink-0 rounded-full ring-4 ring-white/70 ${occupancyStatus.lightClass}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold uppercase tracking-wide">{occupancyStatus.label}</p>
                    <p className="mt-1 text-sm">{occupancyStatus.message}</p>
                    <p className="mt-1 text-xs opacity-80">Count-only ER Sheet sync · website refreshes every 30 seconds</p>
                  </div>
                  <span className="rounded-xl border border-current/15 bg-white/70 px-4 py-2 text-sm font-bold tabular-nums">{occupiedBeds} / 3 beds</span>
                </div>
              )}
            </section>
            <div className="flex flex-wrap gap-3">
              {content.generalInformation || content.highlights.length ? (
                <Link href="#general-information" className="rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-800">Explore services</Link>
              ) : null}
              <Link href="#clinic-schedule" className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-white px-5 py-3 text-sm font-semibold text-violet-800 transition hover:bg-violet-50">
                <CalendarDays size={16} aria-hidden="true" />
                Service schedule
              </Link>
            </div>

            {content.generalInformation || content.highlights.length ? (
              <section id="general-information" className="scroll-mt-28">
                <div className="mb-5 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700"><Stethoscope size={21} aria-hidden="true" /></span>
                  <h2 className="text-2xl font-semibold tracking-[-0.04em] text-slate-900">General Information</h2>
                </div>
                {content.generalInformation ? <p className="whitespace-pre-line text-base leading-7 text-slate-600">{content.generalInformation}</p> : null}
                {content.highlights.length ? (
                  <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {content.highlights.map((item, index) => (
                      <article key={`${item.title}-${index}`} className="rounded-2xl border border-violet-200 bg-white p-5 shadow-[0_10px_26px_rgba(37,27,88,0.04)]">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><ClipboardList size={19} aria-hidden="true" /></div>
                        <h3 className="mt-4 font-semibold text-slate-900">{item.title}</h3>
                        {item.description ? <p className="mt-2 text-sm leading-6 text-slate-600">{item.description}</p> : null}
                      </article>
                    ))}
                  </div>
                ) : null}
              </section>
            ) : null}

            <section id="clinic-schedule" className="scroll-mt-28">
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700"><CalendarDays size={21} aria-hidden="true" /></span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-700">Service availability</p>
                  <h2 className="text-2xl font-semibold tracking-[-0.04em] text-slate-900">Schedule</h2>
                </div>
              </div>
              {content.clinicSchedule.length ? (
                <div className="overflow-x-auto rounded-2xl border border-violet-200 bg-white">
                  <table className="w-full min-w-[680px] text-left">
                    <thead className="bg-violet-50"><tr>
                      <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600">Service</th>
                      <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600">Days</th>
                      <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600">Hours</th>
                      <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600">Notes</th>
                    </tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {content.clinicSchedule.map((item, index) => (
                        <tr key={`${item.clinic}-${index}`} className="align-top">
                          <td className="px-5 py-4 text-sm font-semibold text-slate-900">{item.clinic}</td>
                          <td className="px-5 py-4 text-sm text-slate-600">{item.days || "—"}</td>
                          <td className="px-5 py-4 text-sm text-slate-600">{item.hours || "—"}</td>
                          <td className="px-5 py-4 text-sm text-slate-600">{item.notes || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <div className="rounded-2xl border border-dashed border-violet-200 bg-white p-7 text-center text-sm text-slate-600">Emergency Department service hours will be posted once confirmed.</div>}
            </section>

            <section className="rounded-3xl border border-violet-200 bg-violet-50/60 p-6 sm:p-8">
              <div className="mx-auto max-w-6xl text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-violet-700 shadow-sm"><ClipboardList size={20} aria-hidden="true" /></div>
                <h2 className="mt-4 text-2xl font-semibold tracking-[-0.04em] text-slate-900">Emergency Department Organizational Structure</h2>
                {content.organizationalStructureDescription ? <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{content.organizationalStructureDescription}</p> : null}
                {content.organizationalChartImageUrl ? (
                  <a href={content.organizationalChartImageUrl} target="_blank" rel="noreferrer" className="mt-5 block overflow-hidden rounded-2xl border border-violet-200 bg-white p-3">
                    <CreditedImage src={content.organizationalChartImageUrl} alt="Emergency Department organizational chart" className="mx-auto max-h-[720px] w-full object-contain" />
                    <span className="mt-2 block text-xs text-slate-500">Select the chart to view it at full size.</span>
                  </a>
                ) : <p className="mt-4 text-sm text-slate-600">The Emergency Department organizational chart will appear here once uploaded.</p>}
              </div>
            </section>
          </div>
        ) : null}
      </section>
    </PublicShell>
  );
}
