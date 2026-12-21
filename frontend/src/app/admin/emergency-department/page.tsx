"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminEmergencyDepartment,
  removeEmergencyDepartmentImage,
  updateEmergencyDepartment,
  uploadEmergencyDepartmentChart,
  uploadEmergencyDepartmentImages,
  type EmergencyDepartmentContent,
} from "@/lib/api/emergency-department";

export default function AdminEmergencyDepartmentPage() {
  return (
    <DepartmentEditor<EmergencyDepartmentContent>
      name="Emergency Department"
      defaultTitle="Emergency Department"
      publicPath="/emergency-department"
      getContent={getAdminEmergencyDepartment}
      updateContent={updateEmergencyDepartment}
      uploadImages={uploadEmergencyDepartmentImages}
      removeImage={removeEmergencyDepartmentImage}
      uploadChart={uploadEmergencyDepartmentChart}
    />
  );
}
