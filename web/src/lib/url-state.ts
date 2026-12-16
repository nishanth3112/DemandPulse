import { useCallback } from "react";
import { useSearchParams } from "react-router";

/** A query parameter limited to known values; unknown or missing values read as the fallback. */
export function useParam<T extends string>(name: string, allowed: readonly T[], fallback: T): [T, (v: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(name);
  const value = raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const set = useCallback(
    (next: T) =>
      setParams((prev) => {
        const out = new URLSearchParams(prev);
        if (next === fallback) out.delete(name);
        else out.set(name, next);
        return out;
      }),
    [name, fallback, setParams],
  );
  return [value, set];
}

/** A query parameter that may be absent (meaning "all"); unknown values read as absent. */
export function useOptionalParam(name: string, allowed: readonly string[]): [string | null, (v: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(name);
  const value = raw !== null && allowed.includes(raw) ? raw : null;
  const set = useCallback(
    (next: string | null) =>
      setParams((prev) => {
        const out = new URLSearchParams(prev);
        if (next === null) out.delete(name);
        else out.set(name, next);
        return out;
      }),
    [name, setParams],
  );
  return [value, set];
}
