"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminDental,
  removeDentalImage,
  updateDental,
  uploadDentalImages,
  uploadDentalOrganizationalChart,
  type DentalContent,
} from "@/lib/api/dental";

export default function AdminDentalPage() {
  return (
    <DepartmentEditor<DentalContent>
      name="Dental"
      defaultTitle="Dental Department"
      publicPath="/dental"
      getContent={getAdminDental}
      updateContent={updateDental}
      uploadImages={uploadDentalImages}
      removeImage={removeDentalImage}
      uploadChart={uploadDentalOrganizationalChart}
    />
  );
}
