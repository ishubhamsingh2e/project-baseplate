import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Badge,
  ScrollArea,
} from "@platform/ui";

export interface DocsApiRow {
  prop: string;
  type: string;
  defaultVal?: string;
  description: string;
}

export function DocsApiTable({
  title,
  subtitle,
  propHeading = "Prop / Key",
  rows,
}: {
  title: string;
  subtitle?: string;
  propHeading?: string;
  rows: DocsApiRow[];
}) {
  return (
    <div className="space-y-2.5">
      <div>
        <h3 className="text-base font-semibold tracking-tight">{title}</h3>
        {subtitle && (
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
      <ScrollArea
        orientation="horizontal"
        maskHeight={16}
        className="w-full rounded-lg border border-border bg-card"
      >
        <Table className="min-w-[680px]">
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="w-[210px] text-xs">{propHeading}</TableHead>
              <TableHead className="w-[240px] text-xs">Type</TableHead>
              <TableHead className="w-[120px] text-xs">Default</TableHead>
              <TableHead className="text-xs">Description</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.prop}>
                <TableCell className="align-top whitespace-nowrap font-mono text-xs font-medium text-foreground">
                  {r.prop}
                </TableCell>
                <TableCell className="align-top whitespace-nowrap font-mono text-[11px] text-foreground">
                  {r.type}
                </TableCell>
                <TableCell className="align-top whitespace-nowrap">
                  <Badge
                    variant="secondary"
                    className="whitespace-nowrap font-mono text-[10px] font-normal"
                  >
                    {r.defaultVal ?? "—"}
                  </Badge>
                </TableCell>
                <TableCell className="align-top whitespace-nowrap text-xs leading-relaxed text-muted-foreground">
                  {r.description}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    </div>
  );
}
