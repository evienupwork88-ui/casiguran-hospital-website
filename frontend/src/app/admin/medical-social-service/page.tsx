"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminMedicalSocialService,
  removeMedicalSocialServiceImage,
  updateMedicalSocialService,
  uploadMedicalSocialServiceImages,
  uploadMedicalSocialServiceOrganizationalChart,
  type MedicalSocialServiceContent,
} from "@/lib/api/medical-social-service";

export default function AdminMedicalSocialServicePage() {
  return (
    <DepartmentEditor<MedicalSocialServiceContent>
      name="Medical Social Service Department"
      defaultTitle="Medical Social Service Department"
      publicPath="/medical-social-service"
      getContent={getAdminMedicalSocialService}
      updateContent={updateMedicalSocialService}
      uploadImages={uploadMedicalSocialServiceImages}
      removeImage={removeMedicalSocialServiceImage}
      uploadChart={uploadMedicalSocialServiceOrganizationalChart}
    />
  );
}
