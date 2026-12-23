"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminPharmacy,
  removePharmacyImage,
  updatePharmacy,
  uploadPharmacyImages,
  uploadPharmacyOrganizationalChart,
  type PharmacyContent,
} from "@/lib/api/pharmacy";

export default function AdminPharmacyPage() {
  return (
    <DepartmentEditor<PharmacyContent>
      name="Pharmacy Department"
      defaultTitle="Pharmacy Department"
      publicPath="/pharmacy"
      getContent={getAdminPharmacy}
      updateContent={updatePharmacy}
      uploadImages={uploadPharmacyImages}
      removeImage={removePharmacyImage}
      uploadChart={uploadPharmacyOrganizationalChart}
    />
  );
}
