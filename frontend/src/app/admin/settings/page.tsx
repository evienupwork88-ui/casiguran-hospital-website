"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminButton, AdminCard } from "@/components/admin/ui";
import { useNotifications } from "@/components/providers/notification-provider";
import { getAdminSettings, updateSettings, type AdministrativeOfficeHourDay } from "@/lib/api/settings";

const weekdayOrder: AdministrativeOfficeHourDay["day"][] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const dayLabels: Record<AdministrativeOfficeHourDay["day"], string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

const defaultAdministrativeSchedule: AdministrativeOfficeHourDay[] = weekdayOrder.map((day) => ({
  day,
  isOpen: false,
  startTime: "",
  endTime: "",
}));

const emptyForm = {
  address: "",
  phone: "",
  email: "",
  facebookUrl: "",
  officeHours: "",
  administrativeOfficeHours: defaultAdministrativeSchedule,
  emergencyServices24Hours: false,
  mapEmbedUrl: "",
};

const inputClassName = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500";
const labelClassName = "block text-sm font-medium text-slate-700";

export default function AdminSettingsPage() {
  const [form, setForm] = useState(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const { showSuccess, showError } = useNotifications();

  useEffect(() => {
    async function loadSettings() {
      try {
        const data = await getAdminSettings();
        setLoadError("");
        setForm({
          address: data.address ?? "",
          phone: data.phone ?? "",
          email: data.email ?? "",
          facebookUrl: data.facebookUrl ?? "",
          officeHours: data.officeHours ?? "",
          administrativeOfficeHours: data.administrativeOfficeHours?.length ? data.administrativeOfficeHours : defaultAdministrativeSchedule,
          emergencyServices24Hours: Boolean(data.emergencyServices24Hours),
          mapEmbedUrl: data.mapEmbedUrl ?? "",
        });
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Unable to load settings.");
      } finally {
        setIsLoading(false);
      }
    }

    loadSettings();
  }, []);

  function applyWeekdayTemplate() {
    const mondaySchedule = form.administrativeOfficeHours.find((day) => day.day === "monday");

    if (!mondaySchedule) {
      return;
    }

    setForm((current) => ({
      ...current,
      administrativeOfficeHours: current.administrativeOfficeHours.map((day) =>
        weekdayOrder.slice(0, 5).includes(day.day)
          ? {
              ...day,
              isOpen: mondaySchedule.isOpen,
              startTime: mondaySchedule.startTime,
              endTime: mondaySchedule.endTime,
            }
          : day,
      ),
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const saved = await updateSettings(form);
      setForm({
        address: saved.address ?? "",
        phone: saved.phone ?? "",
        email: saved.email ?? "",
        facebookUrl: saved.facebookUrl ?? "",
        officeHours: saved.officeHours ?? "",
        administrativeOfficeHours: saved.administrativeOfficeHours?.length ? saved.administrativeOfficeHours : defaultAdministrativeSchedule,
        emergencyServices24Hours: Boolean(saved.emergencyServices24Hours),
        mapEmbedUrl: saved.mapEmbedUrl ?? "",
      });
      showSuccess("Settings saved successfully.", "Success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save settings.";
      setError(message);
      showError(message, "Unable to save settings");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AdminShell title="Site Settings">
      <div className="space-y-5">
        <p className="text-sm leading-6 text-slate-600">Manage the hospital’s contact details, administrative hours, emergency service availability, and website extras.</p>
        {loadError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</div> : null}
        <form onSubmit={handleSubmit} className="space-y-5">
          <AdminCard>
            <h2 className="text-lg font-semibold text-slate-900">Contact details</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className={`${labelClassName} md:col-span-2`}>
                Address
                <input maxLength={500} value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} className={inputClassName} />
              </label>
              <label className={labelClassName}>
                Phone
                <input maxLength={50} value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} className={inputClassName} />
              </label>
              <label className={labelClassName}>
                Email
                <input type="email" maxLength={254} value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className={inputClassName} />
              </label>
              <label className={`${labelClassName} md:col-span-2`}>
                Facebook URL
                <input maxLength={2048} value={form.facebookUrl} onChange={(event) => setForm((current) => ({ ...current, facebookUrl: event.target.value }))} className={inputClassName} />
              </label>
            </div>
          </AdminCard>

          <AdminCard>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Administrative office hours</h2>
                <p className="mt-1 text-sm text-slate-600">Configure the administrative schedule separately from emergency services.</p>
              </div>
              <AdminButton type="button" variant="secondary" onClick={applyWeekdayTemplate}>Apply Monday to Friday</AdminButton>
            </div>

            <div className="mt-4 divide-y divide-slate-200">
              {form.administrativeOfficeHours.map((day) => (
                <div key={day.day} className="grid grid-cols-2 gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[140px_120px_minmax(0,1fr)_minmax(0,1fr)] md:items-end">
                  <div className="self-center text-sm font-medium text-slate-700">{dayLabels[day.day]}</div>
                  <label className="flex items-center gap-2 self-center text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={day.isOpen}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          administrativeOfficeHours: current.administrativeOfficeHours.map((entry) =>
                            entry.day === day.day ? { ...entry, isOpen: event.target.checked } : entry,
                          ),
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-violet-700"
                    />
                    Open
                  </label>
                  <label className={labelClassName}>
                    Start time
                    <input
                      type="time"
                      aria-label={`${dayLabels[day.day]} start time`}
                      value={day.startTime}
                      disabled={!day.isOpen}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          administrativeOfficeHours: current.administrativeOfficeHours.map((entry) =>
                            entry.day === day.day ? { ...entry, startTime: event.target.value } : entry,
                          ),
                        }))
                      }
                      className={`${inputClassName} disabled:cursor-not-allowed disabled:opacity-60`}
                    />
                  </label>
                  <label className={labelClassName}>
                    End time
                    <input
                      type="time"
                      aria-label={`${dayLabels[day.day]} end time`}
                      value={day.endTime}
                      disabled={!day.isOpen}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          administrativeOfficeHours: current.administrativeOfficeHours.map((entry) =>
                            entry.day === day.day ? { ...entry, endTime: event.target.value } : entry,
                          ),
                        }))
                      }
                      className={`${inputClassName} disabled:cursor-not-allowed disabled:opacity-60`}
                    />
                  </label>
                </div>
              ))}
            </div>
          </AdminCard>

          <AdminCard>
            <h2 className="text-lg font-semibold text-slate-900">Emergency services</h2>
            <label className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.emergencyServices24Hours}
                onChange={(event) => setForm((current) => ({ ...current, emergencyServices24Hours: event.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-violet-700"
              />
              Open 24 hours, 7 days a week
            </label>
          </AdminCard>

          <AdminCard>
            <h2 className="text-lg font-semibold text-slate-900">Website extras</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className={labelClassName}>
                Legacy office hours notes
                <input maxLength={1000} value={form.officeHours} onChange={(event) => setForm((current) => ({ ...current, officeHours: event.target.value }))} className={inputClassName} placeholder="Optional legacy note for compatibility" />
              </label>
              <label className={labelClassName}>
                Map embed URL
                <input maxLength={2048} value={form.mapEmbedUrl} onChange={(event) => setForm((current) => ({ ...current, mapEmbedUrl: event.target.value }))} className={inputClassName} />
              </label>
            </div>
          </AdminCard>

          {error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
          <div className="flex justify-end">
            <AdminButton type="submit" disabled={isLoading || isSubmitting}>{isSubmitting ? "Saving..." : "Save settings"}</AdminButton>
          </div>
        </form>

        <Link href="/admin/content" className="inline-block text-sm font-medium text-violet-700 hover:text-violet-800">
          Back to content overview
        </Link>
      </div>
    </AdminShell>
  );
}
