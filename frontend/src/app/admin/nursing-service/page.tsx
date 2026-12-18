"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminNursingService,
  removeNursingServiceImage,
  updateNursingService,
  uploadNursingServiceImages,
  uploadNursingServiceOrganizationalChart,
  type NursingServiceContent,
} from "@/lib/api/nursing-service";

export default function AdminNursingServicePage() {
  return (
    <DepartmentEditor<NursingServiceContent>
      name="Nursing Service"
      defaultTitle="Nursing Service"
      publicPath="/nursing-service"
      getContent={getAdminNursingService}
      updateContent={updateNursingService}
      uploadImages={uploadNursingServiceImages}
      removeImage={removeNursingServiceImage}
      uploadChart={uploadNursingServiceOrganizationalChart}
    />
  );
}
