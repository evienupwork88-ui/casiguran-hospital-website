"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminObstetricsAndGynecology,
  removeObstetricsAndGynecologyImage,
  updateObstetricsAndGynecology,
  uploadObstetricsAndGynecologyImages,
  uploadObstetricsAndGynecologyOrganizationalChart,
  type ObstetricsAndGynecologyContent,
} from "@/lib/api/obstetrics-and-gynecology";

export default function AdminObstetricsAndGynecologyPage() {
  return (
    <DepartmentEditor<ObstetricsAndGynecologyContent>
      name="Obstetrics and Gynecology"
      defaultTitle="Obstetrics and Gynecology"
      publicPath="/obstetrics-and-gynecology"
      getContent={getAdminObstetricsAndGynecology}
      updateContent={updateObstetricsAndGynecology}
      uploadImages={uploadObstetricsAndGynecologyImages}
      removeImage={removeObstetricsAndGynecologyImage}
      uploadChart={uploadObstetricsAndGynecologyOrganizationalChart}
    />
  );
}
