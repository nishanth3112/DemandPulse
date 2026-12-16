import { Link } from "react-router";
import { PageHeader } from "@/components/layout/AppShell";

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <div className="card-surface flex flex-col items-start gap-3 p-6">
        <p>This address does not match a page.</p>
        <Link to="/" className="inline-flex h-11 items-center font-medium text-accent underline underline-offset-4 md:h-auto">Go to the overview</Link>
      </div>
    </>
  );
}
