"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminOpd,
  removeOpdImage,
  updateOpd,
  uploadOpdImages,
  uploadOpdOrganizationalChart,
  type OpdContent,
} from "@/lib/api/opd";

export default function AdminOpdPage() {
  return (
    <DepartmentEditor<OpdContent>
      name="Out-Patient Department"
      defaultTitle="Out-Patient Department"
      publicPath="/opd"
      getContent={getAdminOpd}
      updateContent={updateOpd}
      uploadImages={uploadOpdImages}
      removeImage={removeOpdImage}
      uploadChart={uploadOpdOrganizationalChart}
      removeConfirmationText="Remove this photo from the OPD slideshow?"
      clearSelectedChartOnOpen={false}
      multilineHighlightDescription={false}
    />
  );
}
