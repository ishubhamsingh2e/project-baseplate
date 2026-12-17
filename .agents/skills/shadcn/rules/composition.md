# shadcn/ui Composition Rules

## 1. Compound Component Pattern
Always use compound components with their structured sub-elements:
- **Dialog**: `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`.
- **Card**: `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`.
- **DropdownMenu**: `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuSeparator`.

## 2. Compose Rather Than Hand-Roll
Do not write monolithic HTML for common UI patterns:
- Instead of building custom modal overlays with fixed backdrops, use the standard `Dialog` or `Sheet`.
- Instead of custom tooltips, use `Tooltip` with `TooltipTrigger` and `TooltipContent`.
- Instead of custom tab bars, use `Tabs`, `TabsList`, `TabsTrigger`, and `TabsContent`.

## 3. Accessible Focus States
All interactive triggers must retain accessible focus rings (`focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`).
