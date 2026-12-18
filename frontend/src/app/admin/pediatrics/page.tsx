"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminPediatrics,
  removePediatricsImage,
  updatePediatrics,
  uploadPediatricsImages,
  uploadPediatricsOrganizationalChart,
  type PediatricsContent,
} from "@/lib/api/pediatrics";

export default function AdminPediatricsPage() {
  return (
    <DepartmentEditor<PediatricsContent>
      name="Pediatrics"
      defaultTitle="Pediatrics"
      publicPath="/pediatrics"
      getContent={getAdminPediatrics}
      updateContent={updatePediatrics}
      uploadImages={uploadPediatricsImages}
      removeImage={removePediatricsImage}
      uploadChart={uploadPediatricsOrganizationalChart}
    />
  );
}
