"use client";

import {
  ServiceGroupDepartmentEditor,
  type ServiceGroupDepartmentContent,
  type ServiceGroupDepartmentForm,
} from "@/components/admin/service-group-department-editor";
import {
  getAdminPathologyAndLaboratories,
  removePathologyAndLaboratoriesImage,
  updatePathologyAndLaboratories,
  uploadPathologyAndLaboratoriesOrganizationalChart,
  uploadPathologyAndLaboratoriesImages,
  type PathologyAndLaboratoriesContent,
  type PathologyAndLaboratoriesServiceGroup,
} from "@/lib/api/pathology-laboratories";

const defaultLaboratoryServiceGroups: PathologyAndLaboratoriesServiceGroup[] = [
  { category: "Laboratory Services", services: [] },
  { category: "Send-out Laboratory", services: [] },
];

function toEditorContent(content: PathologyAndLaboratoriesContent): ServiceGroupDepartmentContent<PathologyAndLaboratoriesServiceGroup> {
  return { ...content, serviceGroups: content.laboratoryServiceGroups };
}

async function getContent() {
  return toEditorContent(await getAdminPathologyAndLaboratories());
}

async function updateContent(form: ServiceGroupDepartmentForm<PathologyAndLaboratoriesServiceGroup>) {
  const { serviceGroups, ...fields } = form;
  return toEditorContent(await updatePathologyAndLaboratories({ ...fields, laboratoryServiceGroups: serviceGroups }));
}

async function uploadImages(files: File[]) {
  return toEditorContent(await uploadPathologyAndLaboratoriesImages(files));
}

async function removeImage(index: number) {
  return toEditorContent(await removePathologyAndLaboratoriesImage(index));
}

async function uploadChart(file: File) {
  return toEditorContent(await uploadPathologyAndLaboratoriesOrganizationalChart(file));
}

export default function AdminPathologyAndLaboratoriesPage() {
  return (
    <ServiceGroupDepartmentEditor
      name="Pathology and Laboratories"
      defaultTitle="Pathology and Laboratories"
      publicPath="/pathology-laboratories"
      serviceListTitle="Laboratory test list"
      removeConfirmationText="Remove this photo from the Pathology and Laboratories slideshow?"
      defaultServiceGroups={defaultLaboratoryServiceGroups}
      getContent={getContent}
      updateContent={updateContent}
      uploadImages={uploadImages}
      removeImage={removeImage}
      uploadChart={uploadChart}
    />
  );
}
