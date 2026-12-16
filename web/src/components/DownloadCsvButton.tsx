import { Download } from "lucide-react";
import { useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { type CsvCell, type CsvColumn, csvFileName, downloadCsv, toCsv } from "@/lib/csv";

export function DownloadCsvButton({ view, columns, rows }: { view: string; columns: CsvColumn[]; rows: Record<string, CsvCell>[] }) {
  const { pathname, search } = useLocation();
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="size-11 md:size-8"
            aria-label={`Download ${view} as CSV`}
            onClick={() => downloadCsv(csvFileName(pathname, view, search), toCsv(columns, rows))}
          >
            <Download aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Download CSV</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
