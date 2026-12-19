interface TranslationApiResponse {
  translation: string;
}

interface ApiError {
  error?: string;
}

export async function translateEnglishToMarathi(text: string): Promise<string> {
  const response = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const apiMessage =
      typeof body === "object" && body !== null && "error" in body
        ? (body as ApiError).error
        : undefined;
    throw new Error(apiMessage || "Unable to translate this text. Please try again.");
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("translation" in body) ||
    typeof body.translation !== "string"
  ) {
    throw new Error("The translation service returned an unexpected response.");
  }

  return (body as TranslationApiResponse).translation;
}
