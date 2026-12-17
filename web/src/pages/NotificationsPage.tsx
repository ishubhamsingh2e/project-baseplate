import * as React from "react";
import { useNavigate } from "react-router";
import {
  useNotifications,
  type NotificationEntry,
  type NotificationFilter,
} from "@platform/web-sdk";
import {
  AppIcon,
  Button,
  Checkbox,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
  WorkspacePageLayout,
  cn,
} from "@platform/ui";
import {
  Bell,
  Checks,
  EnvelopeOpen,
  EnvelopeSimple,
  Star,
  Trash,
} from "@phosphor-icons/react";

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just Now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = React.useState<NotificationFilter>("all");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [bulkBusy, setBulkBusy] = React.useState(false);

  const {
    items,
    unreadCount,
    isLoading,
    markRead,
    toggleStar,
    markAllRead,
    deleteNotification,
  } = useNotifications("all");

  const readCount = items.filter((n) => n.isRead).length;
  const displayedItems = React.useMemo(() => {
    if (activeTab === "unread") return items.filter((n) => !n.isRead);
    if (activeTab === "read") return items.filter((n) => n.isRead);
    return items;
  }, [items, activeTab]);

  // Prune selections that are no longer visible in the current filter
  React.useEffect(() => {
    const visibleSet = new Set(displayedItems.map((i) => i.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (visibleSet.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [displayedItems]);

  const allSelected =
    displayedItems.length > 0 && selectedIds.size === displayedItems.length;
  const someSelected =
    selectedIds.size > 0 && selectedIds.size < displayedItems.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayedItems.map((i) => i.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBulkMarkRead = async (isRead: boolean) => {
    if (selectedIds.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      await Promise.all(
        Array.from(selectedIds).map((id) => markRead(id, isRead)),
      );
      setSelectedIds(new Set());
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      await Promise.all(
        Array.from(selectedIds).map((id) => deleteNotification(id)),
      );
      setSelectedIds(new Set());
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRowClick = async (item: NotificationEntry) => {
    if (!item.isRead) {
      await markRead(item.id, true);
    } else if (!item.actionUrl) {
      await markRead(item.id, false);
    }
    if (item.actionUrl) {
      if (
        item.actionUrl.startsWith("/files/download") ||
        item.actionUrl.startsWith("http://") ||
        item.actionUrl.startsWith("https://")
      ) {
        const link = document.createElement("a");
        link.href = item.actionUrl;
        link.download = "";
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        link.remove();
      } else {
        navigate(item.actionUrl);
      }
    }
  };

  return (
    <WorkspacePageLayout
      title="Notifications"
      subtitle={
        unreadCount > 0
          ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
          : "All caught up"
      }
      contentClassName="p-4 sm:p-6"
      headerActions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {selectedIds.size > 0 ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkBusy}
                onClick={() => void handleBulkMarkRead(true)}
                className="h-8 gap-1.5 text-xs cursor-pointer"
              >
                <AppIcon icon={EnvelopeOpen} size="sm" color="muted" />
                <span>Mark as read</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkBusy}
                onClick={() => void handleBulkMarkRead(false)}
                className="h-8 gap-1.5 text-xs cursor-pointer"
              >
                <AppIcon icon={EnvelopeSimple} size="sm" color="muted" />
                <span>Mark as unread</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkBusy}
                onClick={() => void handleBulkDelete()}
                className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive cursor-pointer"
              >
                <AppIcon icon={Trash} size="sm" color="inherit" />
                <span>Delete</span>
              </Button>
            </>
          ) : (
            unreadCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void markAllRead()}
                className="h-8 gap-1.5 text-xs cursor-pointer"
              >
                <AppIcon icon={Checks} size="sm" color="muted" />
                <span>Mark all as read</span>
              </Button>
            )
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as NotificationFilter)}
        >
          <div className="border-b border-border">
            <TabsList
              variant="line"
              className="h-auto justify-start gap-5 rounded-none bg-transparent p-0"
            >
              <TabsTrigger
                value="all"
                className="h-9 flex-none gap-2 rounded-none px-1 py-0 text-xs font-medium cursor-pointer after:bottom-0!"
              >
                <span>All</span>
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 font-mono text-[10px] leading-none text-foreground tabular-nums">
                  {items.length}
                </span>
              </TabsTrigger>
              <TabsTrigger
                value="read"
                className="h-9 flex-none gap-2 rounded-none px-1 py-0 text-xs font-medium cursor-pointer after:bottom-0!"
              >
                <span>Read</span>
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 font-mono text-[10px] leading-none text-foreground tabular-nums">
                  {readCount}
                </span>
              </TabsTrigger>
              <TabsTrigger
                value="unread"
                className="h-9 flex-none gap-2 rounded-none px-1 py-0 text-xs font-medium cursor-pointer after:bottom-0!"
              >
                <span>Unread</span>
                <span
                  className={cn(
                    "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[10px] leading-none tabular-nums",
                    unreadCount > 0
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground",
                  )}
                >
                  {unreadCount}
                </span>
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>

        <div className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-xs">
          {isLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Loading notifications...
            </div>
          ) : displayedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <AppIcon
                icon={Bell}
                size={22}
                color="muted"
                className="mb-2 opacity-60"
              />
              <p className="text-sm font-medium text-foreground">
                No notifications
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {activeTab === "unread"
                  ? "You have read all your notifications."
                  : activeTab === "read"
                    ? "No read notifications yet."
                    : "Your notification inbox is empty."}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile stacked list */}
              <div className="divide-y divide-border/60 sm:hidden">
                <div className="flex items-center gap-2 bg-muted/20 px-3 py-2">
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onCheckedChange={toggleSelectAll}
                    aria-label="Select all notifications"
                    className="cursor-pointer"
                  />
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Select all
                  </span>
                </div>
                {displayedItems.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      onClick={() => void handleRowClick(item)}
                      className={cn(
                        "flex items-start gap-2.5 p-3 cursor-pointer transition-colors",
                        !item.isRead && "bg-muted/25",
                        isSelected && "bg-muted/40",
                      )}
                    >
                      {/* Left action bar */}
                      <div
                        className="flex h-6 shrink-0 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectOne(item.id)}
                          aria-label={`Select ${item.title}`}
                          className="mr-0.5 cursor-pointer"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => void toggleStar(item.id)}
                          aria-label={
                            item.isStarred ? "Remove star" : "Star notification"
                          }
                          title={
                            item.isStarred ? "Remove star" : "Star notification"
                          }
                        >
                          <AppIcon
                            icon={Star}
                            size={14}
                            weight={item.isStarred ? "fill" : "regular"}
                            className={
                              item.isStarred
                                ? "text-amber-500"
                                : "text-muted-foreground"
                            }
                          />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => void markRead(item.id, !item.isRead)}
                          aria-label={
                            item.isRead ? "Mark as unread" : "Mark as read"
                          }
                          title={item.isRead ? "Mark as unread" : "Mark as read"}
                        >
                          <AppIcon
                            icon={item.isRead ? EnvelopeSimple : EnvelopeOpen}
                            size={14}
                            color="muted"
                          />
                        </Button>
                        <span
                          className={cn(
                            "ml-0.5 size-2 shrink-0 rounded-full",
                            !item.isRead ? "bg-destructive" : "bg-transparent",
                          )}
                          aria-hidden="true"
                        />
                      </div>

                      {/* Content */}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={cn(
                              "text-xs text-foreground leading-snug",
                              !item.isRead ? "font-semibold" : "font-medium",
                            )}
                          >
                            {item.title}
                          </span>
                          <span className="shrink-0 text-[11px] text-muted-foreground whitespace-nowrap">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        {item.body && (
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {item.body}
                          </p>
                        )}
                      </div>

                      {/* Right action bar */}
                      <div
                        className="flex shrink-0 items-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => void deleteNotification(item.id)}
                          aria-label={`Delete ${item.title}`}
                          title="Delete notification"
                          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <AppIcon icon={Trash} size={14} color="inherit" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop / tablet table */}
              <div className="hidden sm:block">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-24 pl-3 pr-2">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={allSelected}
                            indeterminate={someSelected}
                            onCheckedChange={toggleSelectAll}
                            aria-label="Select all notifications"
                            className="cursor-pointer"
                          />
                          <span className="text-[11px] font-medium text-muted-foreground">
                            Actions
                          </span>
                        </div>
                      </TableHead>
                      <TableHead className="w-6 px-1" />
                      <TableHead className="text-[11px] font-medium text-muted-foreground">
                        Notification
                      </TableHead>
                      <TableHead className="w-24 text-right text-[11px] font-medium text-muted-foreground">
                        Time
                      </TableHead>
                      <TableHead className="w-12 pr-3" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedItems.map((item) => {
                      const isSelected = selectedIds.has(item.id);
                      return (
                        <TableRow
                          key={item.id}
                          onClick={() => void handleRowClick(item)}
                          className={cn(
                            "cursor-pointer transition-colors",
                            !item.isRead && "bg-muted/25",
                            isSelected && "bg-muted/40",
                          )}
                        >
                          {/* Left action bar */}
                          <TableCell
                            className="w-24 pl-3 pr-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1">
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleSelectOne(item.id)}
                                aria-label={`Select ${item.title}`}
                                className="mr-1 cursor-pointer"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => void toggleStar(item.id)}
                                aria-label={
                                  item.isStarred
                                    ? "Remove star"
                                    : "Star notification"
                                }
                                title={
                                  item.isStarred
                                    ? "Remove star"
                                    : "Star notification"
                                }
                              >
                                <AppIcon
                                  icon={Star}
                                  size={15}
                                  weight={item.isStarred ? "fill" : "regular"}
                                  className={
                                    item.isStarred
                                      ? "text-amber-500"
                                      : "text-muted-foreground"
                                  }
                                />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() =>
                                  void markRead(item.id, !item.isRead)
                                }
                                aria-label={
                                  item.isRead ? "Mark as unread" : "Mark as read"
                                }
                                title={
                                  item.isRead ? "Mark as unread" : "Mark as read"
                                }
                              >
                                <AppIcon
                                  icon={
                                    item.isRead ? EnvelopeSimple : EnvelopeOpen
                                  }
                                  size={15}
                                  color="muted"
                                />
                              </Button>
                            </div>
                          </TableCell>

                          {/* Unread dot */}
                          <TableCell className="w-6 px-1 align-middle">
                            <div className="flex items-center justify-center">
                              <span
                                className={cn(
                                  "size-2 shrink-0 rounded-full",
                                  !item.isRead
                                    ? "bg-destructive"
                                    : "bg-transparent",
                                )}
                                aria-hidden="true"
                              />
                            </div>
                          </TableCell>

                          {/* Content */}
                          <TableCell className="py-3 whitespace-normal">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                              <span
                                className={cn(
                                  "text-foreground",
                                  !item.isRead
                                    ? "font-semibold"
                                    : "font-medium",
                                )}
                              >
                                {item.title}
                              </span>
                              {item.body && (
                                <span className="text-muted-foreground">
                                  {item.body}
                                </span>
                              )}
                            </div>
                          </TableCell>

                          {/* Timestamp */}
                          <TableCell className="w-24 text-right text-xs whitespace-nowrap text-muted-foreground">
                            {formatRelativeTime(item.createdAt)}
                          </TableCell>

                          {/* Right action bar (Delete) */}
                          <TableCell
                            className="w-12 pr-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => void deleteNotification(item.id)}
                              aria-label={`Delete ${item.title}`}
                              title="Delete notification"
                              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <AppIcon icon={Trash} size={15} color="inherit" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      </div>
    </WorkspacePageLayout>
  );
}
