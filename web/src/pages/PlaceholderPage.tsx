import { PageHeader } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/states";

export default function PlaceholderPage({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState title="This page is being built" hint="It arrives in the next part of the rebuild." />
    </>
  );
}
