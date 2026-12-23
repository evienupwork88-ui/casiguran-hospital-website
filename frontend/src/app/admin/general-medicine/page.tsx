"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminGeneralMedicine,
  removeGeneralMedicineImage,
  updateGeneralMedicine,
  uploadGeneralMedicineImages,
  uploadGeneralMedicineOrganizationalChart,
  type GeneralMedicineContent,
} from "@/lib/api/general-medicine";

export default function AdminGeneralMedicinePage() {
  return (
    <DepartmentEditor<GeneralMedicineContent>
      name="General Medicine"
      defaultTitle="General Medicine"
      publicPath="/general-medicine"
      getContent={getAdminGeneralMedicine}
      updateContent={updateGeneralMedicine}
      uploadImages={uploadGeneralMedicineImages}
      removeImage={removeGeneralMedicineImage}
      uploadChart={uploadGeneralMedicineOrganizationalChart}
    />
  );
}
