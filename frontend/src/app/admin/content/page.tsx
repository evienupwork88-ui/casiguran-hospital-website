import Link from "next/link";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminCard } from "@/components/admin/ui";

const contentSections = [
  {
    title: "Transparency Seal",
    description: "Manage About CDH institutional pages, the Hospital Development Plan PDF, and other official transparency documents.",
    links: [
      { label: "Institutional pages", href: "/admin/pages" },
      { label: "Official documents", href: "/admin/documents" },
    ],
  },
  {
    title: "Patient Care",
    description: "Manage dedicated Out-Patient, Emergency Department, Radiology, General Medicine, Obstetrics and Gynecology, Pediatrics, Dental, Medical Social Service, Nutrition and Dietetics, Pharmacy, Pathology and Laboratories, Nursing Service, HIMD, and Billing and Claims pages.",
    links: [
      { label: "Out-Patient Department page", href: "/admin/opd" },
      { label: "Emergency Department page", href: "/admin/emergency-department" },
      { label: "Radiology page", href: "/admin/radiology" },
      { label: "General Medicine page", href: "/admin/general-medicine" },
      { label: "Obstetrics and Gynecology page", href: "/admin/obstetrics-and-gynecology" },
      { label: "Pediatrics page", href: "/admin/pediatrics" },
      { label: "Dental Department page", href: "/admin/dental" },
      { label: "Medical Social Service Department page", href: "/admin/medical-social-service" },
      { label: "Nutrition and Dietetics Department page", href: "/admin/nutrition-and-dietetics" },
      { label: "Pharmacy Department page", href: "/admin/pharmacy" },
      { label: "Pathology and Laboratories page", href: "/admin/pathology-laboratories" },
      { label: "Nursing Service page", href: "/admin/nursing-service" },
      { label: "Health Information Management Department page", href: "/admin/himd" },
      { label: "Billing and Claims page", href: "/admin/billing-claims" },
    ],
  },
  {
    title: "Homepage Gallery",
    description: "Upload and arrange the photos shown in the homepage gallery.",
    links: [{ label: "Manage homepage photos", href: "/admin/home-gallery" }],
  },
  {
    title: "Trainings",
    description: "Create and publish training entries with a description, an optional image, and an external link.",
    links: [{ label: "Manage trainings", href: "/admin/trainings" }],
  },
  {
    title: "Procurement",
    description: "Upload and publish BAC resolutions, bid bulletins, bidding documents, notices, agreements, and procurement records as official documents.",
    links: [{ label: "Manage procurement documents", href: "/admin/documents" }],
  },
  {
    title: "News and Updates",
    description: "Publish and manage CDH news posts and announcements in one combined manager.",
    links: [{ label: "Manage News and Updates", href: "/admin/news" }],
  },
  {
    title: "Data Privacy",
    description: "Publish the Privacy Notice and Data Subject Consent Form using the existing official documents manager.",
    links: [{ label: "Manage privacy documents", href: "/admin/documents" }],
  },
  {
    title: "Contacts",
    description: "Maintain the CMS-driven address, phone, email, map, Facebook link, office hours, and emergency service settings.",
    links: [{ label: "Manage contact settings", href: "/admin/settings" }],
  },
];

export default function AdminContentPage() {
  return (
    <AdminShell title="Content Management">
      <div className="space-y-5">
        <p className="text-sm leading-6 text-slate-600">Choose a section to manage public website content.</p>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {contentSections.map((section) => {
            const isPatientCare = section.title === "Patient Care";
            return (
              <AdminCard key={section.title} className={isPatientCare ? "md:col-span-2 xl:col-span-3" : ""}>
                <h2 className="text-lg font-semibold text-slate-900">{section.title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{section.description}</p>
                <ul className={`mt-4 grid gap-2 ${isPatientCare ? "sm:grid-cols-2 lg:grid-cols-3" : ""}`}>
                  {section.links.map((link) => (
                    <li key={link.href + link.label}>
                      <Link href={link.href} className="block rounded-lg border border-violet-200 bg-white px-3 py-2.5 text-sm font-semibold text-violet-800 hover:bg-violet-50">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </AdminCard>
            );
          })}
        </div>
      </div>
    </AdminShell>
  );
}
