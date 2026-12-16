import type { z } from "zod";

export class DataError extends Error {
  constructor(
    readonly file: string,
    message: string,
  ) {
    super(message);
    this.name = "DataError";
  }
}

export async function loadJson<T>(file: string, schema: z.ZodType<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  } catch {
    throw new DataError(file, `${file} could not be loaded (network error)`);
  }
  if (!response.ok) throw new DataError(file, `${file} could not be loaded (HTTP ${response.status})`);
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new DataError(file, `${file} is not valid JSON`);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") || "(root)";
    throw new DataError(file, `${file} does not match the expected format at ${path}: ${issue?.message ?? "invalid"}`);
  }
  return parsed.data;
}
