"use client";

import { DepartmentEditor } from "@/components/admin/department-editor";
import {
  getAdminNutritionAndDietetics,
  removeNutritionAndDieteticsImage,
  updateNutritionAndDietetics,
  uploadNutritionAndDieteticsImages,
  uploadNutritionAndDieteticsOrganizationalChart,
  type NutritionAndDieteticsContent,
} from "@/lib/api/nutrition-and-dietetics";

export default function AdminNutritionAndDieteticsPage() {
  return (
    <DepartmentEditor<NutritionAndDieteticsContent>
      name="Nutrition and Dietetics Department"
      defaultTitle="Nutrition and Dietetics Department"
      publicPath="/nutrition-and-dietetics"
      getContent={getAdminNutritionAndDietetics}
      updateContent={updateNutritionAndDietetics}
      uploadImages={uploadNutritionAndDieteticsImages}
      removeImage={removeNutritionAndDieteticsImage}
      uploadChart={uploadNutritionAndDieteticsOrganizationalChart}
    />
  );
}
