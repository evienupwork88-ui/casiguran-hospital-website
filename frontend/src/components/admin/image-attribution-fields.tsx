"use client";

import { useEffect, useState } from "react";
import { getLocalImageAttribution, setLocalImageAttribution } from "@/lib/image-attribution";

export function ImageAttributionFields({
  files,
  inputClassName = "mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-500 focus:bg-white",
}: {
  files: File[];
  inputClassName?: string;
}) {
  const [values, setValues] = useState<string[]>([]);

  useEffect(() => {
    setValues(files.map((file) => getLocalImageAttribution(file)));
  }, [files]);

  if (!files.length) return null;

  return (
    <div className="mt-3 space-y-3">
      {files.map((file, index) => (
        <label key={`${file.name}-${file.lastModified}-${index}`} className="block text-sm font-medium text-slate-700">
          Photo credit / source for {file.name}
          <input
            type="text"
            required
            maxLength={500}
            value={values[index] ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              setLocalImageAttribution(file, value);
              setValues((current) => current.map((item, currentIndex) => currentIndex === index ? value : item));
            }}
            placeholder="e.g. Photo by Name / Source: URL"
            className={inputClassName}
          />
        </label>
      ))}
    </div>
  );
}
