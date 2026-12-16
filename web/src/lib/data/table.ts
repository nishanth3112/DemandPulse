import { z } from "zod";

const columnar = z.object({ columns: z.array(z.string()), rows: z.array(z.array(z.unknown())) });

/**
 * The export writes row sets as {columns, rows} to halve file size. This schema checks the columns
 * the page needs are present and returns ordinary typed objects, so pages never index by position.
 */
export function tableOf<S extends z.ZodRawShape>(shape: S) {
  const row = z.object(shape);
  const required = Object.keys(shape);
  return columnar.transform((table, ctx) => {
    const missing = required.filter((name) => !table.columns.includes(name));
    if (missing.length) {
      ctx.addIssue({ code: "custom", message: `missing columns: ${missing.join(", ")}` });
      return z.NEVER;
    }
    const out: z.infer<typeof row>[] = [];
    for (const [index, values] of table.rows.entries()) {
      if (values.length !== table.columns.length) {
        ctx.addIssue({ code: "custom", message: `row ${index} has ${values.length} values, expected ${table.columns.length}` });
        return z.NEVER;
      }
      const parsed = row.safeParse(Object.fromEntries(table.columns.map((name, i) => [name, values[i]])));
      if (!parsed.success) {
        ctx.addIssue({ code: "custom", message: `row ${index}: ${parsed.error.message}` });
        return z.NEVER;
      }
      out.push(parsed.data);
    }
    return out;
  });
}
