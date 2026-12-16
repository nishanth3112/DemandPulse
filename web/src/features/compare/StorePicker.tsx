import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CommandDialog, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useManifest } from "@/lib/data/queries";

export function StorePicker({ exclude, onPick, disabled }: { exclude: string[]; onPick: (code: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const stores = (useManifest().data?.stores ?? []).filter((s) => !exclude.includes(s.store_code));
  return (
    <>
      <Button variant="outline" className="h-11 md:h-9" disabled={disabled} onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden /> Add store
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Add a store" description="Search the stores to compare">
        <CommandInput placeholder="Search stores by code, region or format" />
        <CommandList>
          <CommandEmpty>No stores found.</CommandEmpty>
          {stores.map((s) => (
            <CommandItem
              key={s.store_code}
              value={`${s.store_code} ${s.store_region} ${s.store_format}`}
              onSelect={() => {
                onPick(s.store_code);
                setOpen(false);
              }}
            >
              {s.store_code}
              <span className="text-xs text-muted">{s.store_region} · {s.store_format}</span>
            </CommandItem>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}
