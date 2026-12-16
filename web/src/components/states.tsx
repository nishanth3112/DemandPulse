import type { UseQueryResult } from "@tanstack/react-query";
import { AlertTriangle, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function LoadingCard({ height = 180 }: { height?: number }) {
  return (
    <div role="status" aria-label="Loading" className="card-surface p-5">
      <Skeleton className="mb-4 h-4 w-40 bg-chip" />
      <Skeleton className="w-full bg-chip" style={{ height }} />
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="card-surface flex flex-col items-center gap-2 px-6 py-10 text-center">
      <SearchX className="size-6 text-muted" aria-hidden />
      <p className="font-medium">{title}</p>
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function ErrorCard({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div role="alert" className="card-surface flex flex-col items-start gap-3 border-down/40 p-5">
      <div className="flex items-center gap-2 font-medium text-down">
        <AlertTriangle className="size-4" aria-hidden />
        Data could not be shown
      </div>
      <p className="text-sm text-muted">{error.message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export function QueryView<T>({
  query,
  loading,
  children,
}: {
  query: UseQueryResult<T, Error>;
  loading?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <>{loading ?? <LoadingCard />}</>;
  if (query.isError) return <ErrorCard error={query.error} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}
