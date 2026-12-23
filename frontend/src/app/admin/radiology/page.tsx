"use client";

import {
  ServiceGroupDepartmentEditor,
  type ServiceGroupDepartmentContent,
  type ServiceGroupDepartmentForm,
} from "@/components/admin/service-group-department-editor";
import {
  getAdminRadiology,
  removeRadiologyImage,
  updateRadiology,
  uploadRadiologyOrganizationalChart,
  uploadRadiologyImages,
  type RadiologyContent,
  type RadiologyServiceGroup,
} from "@/lib/api/radiology";

const defaultRadiologyServiceGroups: RadiologyServiceGroup[] = [
  { category: "CHEST & THORAX", services: [] },
  { category: "HEAD, NECK & FACE", services: [] },
  { category: "SPINE & VERTEBRAL COLUMN", services: [] },
  { category: "ABDOMEN & PELVIS", services: [] },
  { category: "UPPER EXTREMITY", services: [] },
  { category: "LOWER EXTREMITY", services: [] },
  { category: "SPECIAL PROCEDURES", services: [] },
];

function toEditorContent(content: RadiologyContent): ServiceGroupDepartmentContent<RadiologyServiceGroup> {
  return { ...content, serviceGroups: content.radiologyServiceGroups };
}

async function getContent() {
  return toEditorContent(await getAdminRadiology());
}

async function updateContent(form: ServiceGroupDepartmentForm<RadiologyServiceGroup>) {
  const { serviceGroups, ...fields } = form;
  return toEditorContent(await updateRadiology({ ...fields, radiologyServiceGroups: serviceGroups }));
}

async function uploadImages(files: File[]) {
  return toEditorContent(await uploadRadiologyImages(files));
}

async function removeImage(index: number) {
  return toEditorContent(await removeRadiologyImage(index));
}

async function uploadChart(file: File) {
  return toEditorContent(await uploadRadiologyOrganizationalChart(file));
}

export default function AdminRadiologyPage() {
  return (
    <ServiceGroupDepartmentEditor
      name="Radiology"
      defaultTitle="Radiology"
      publicPath="/radiology"
      serviceListTitle="Radiology test list"
      removeConfirmationText="Remove this photo from the Radiology slideshow?"
      defaultServiceGroups={defaultRadiologyServiceGroups}
      getContent={getContent}
      updateContent={updateContent}
      uploadImages={uploadImages}
      removeImage={removeImage}
      uploadChart={uploadChart}
    />
  );
}
