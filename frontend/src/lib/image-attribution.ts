const localAttributions = new WeakMap<File, string>();
const attributionRequests = new Map<string, Promise<string | null>>();

export function setLocalImageAttribution(file: File, value: string): void {
  localAttributions.set(file, value);
}

export function getLocalImageAttribution(file: File): string {
  return localAttributions.get(file) ?? "";
}

export function appendImageAttributions(formData: FormData, files: File[]): void {
  const attributions = files.map(getLocalImageAttribution);
  if (attributions.some((attribution) => !attribution.trim())) {
    throw new Error("Add a photo credit or source for every uploaded image.");
  }
  formData.append("imageCredits", JSON.stringify(attributions));
}

export function getPublicImageAttribution(imageUrl: string): Promise<string | null> {
  const cached = attributionRequests.get(imageUrl);
  if (cached) return cached;

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  const request = fetch(`${apiBaseUrl}/api/public/image-attribution?${new URLSearchParams({ url: imageUrl })}`, {
    cache: "force-cache",
  }).then(async (response) => {
    if (!response.ok) throw new Error("Unable to load image attribution.");
    const data = await response.json() as { credit: string | null };
    return data.credit;
  }).catch((error: unknown) => {
    attributionRequests.delete(imageUrl);
    throw error;
  });
  attributionRequests.set(imageUrl, request);
  return request;
}
