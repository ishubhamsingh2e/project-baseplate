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

function NotificationRowControls({
  item,
  isSelected,
  iconSize,
  onToggleSelect,
  onToggleStar,
  onMarkRead,
}: {
  item: NotificationEntry;
  isSelected: boolean;
  iconSize: number;
  onToggleSelect: (id: string) => void;
  onToggleStar: (id: string) => Promise<unknown>;
  onMarkRead: (id: string, isRead: boolean) => Promise<unknown>;
}) {
  return (
    <>
      <Checkbox
        checked={isSelected}
        onCheckedChange={() => onToggleSelect(item.id)}
        aria-label={`Select ${item.title}`}
        className="mr-0.5 cursor-pointer"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={() => void onToggleStar(item.id)}
        aria-label={item.isStarred ? "Remove star" : "Star notification"}
        title={item.isStarred ? "Remove star" : "Star notification"}
      >
        <AppIcon
          icon={Star}
          size={iconSize}
          weight={item.isStarred ? "fill" : "regular"}
          className={
            item.isStarred ? "text-amber-500" : "text-muted-foreground"
          }
        />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={() => void onMarkRead(item.id, !item.isRead)}
        aria-label={item.isRead ? "Mark as unread" : "Mark as read"}
        title={item.isRead ? "Mark as unread" : "Mark as read"}
      >
        <AppIcon
          icon={item.isRead ? EnvelopeSimple : EnvelopeOpen}
          size={iconSize}
          color="muted"
        />
      </Button>
    </>
  );
}

function NotificationsHeaderActions({
  selectedCount,
  unreadCount,
  bulkBusy,
  onBulkMarkRead,
  onBulkDelete,
  onMarkAllRead,
}: {
  selectedCount: number;
  unreadCount: number;
  bulkBusy: boolean;
  onBulkMarkRead: (isRead: boolean) => Promise<unknown>;
  onBulkDelete: () => Promise<unknown>;
  onMarkAllRead: () => Promise<unknown>;
}) {
  if (selectedCount > 0) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={bulkBusy}
          onClick={() => void onBulkMarkRead(true)}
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
          onClick={() => void onBulkMarkRead(false)}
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
          onClick={() => void onBulkDelete()}
          className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive cursor-pointer"
        >
          <AppIcon icon={Trash} size="sm" color="inherit" />
          <span>Delete</span>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {unreadCount > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void onMarkAllRead()}
          className="h-8 gap-1.5 text-xs cursor-pointer"
        >
          <AppIcon icon={Checks} size="sm" color="muted" />
          <span>Mark all as read</span>
        </Button>
      )}
    </div>
  );
}

function NotificationsFilterTabs({
  activeTab,
  onTabChange,
  totalCount,
  readCount,
  unreadCount,
}: {
  activeTab: NotificationFilter;
  onTabChange: (tab: NotificationFilter) => void;
  totalCount: number;
  readCount: number;
  unreadCount: number;
}) {
  return (
    <Tabs
      value={activeTab}
      onValueChange={(val) => onTabChange(val as NotificationFilter)}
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
              {totalCount}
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
  );
}

function NotificationsMobileList({
  displayedItems,
  selectedIds,
  allSelected,
  someSelected,
  onToggleSelectAll,
  onToggleSelectOne,
  onRowClick,
  onToggleStar,
  onMarkRead,
  onDelete,
}: {
  displayedItems: NotificationEntry[];
  selectedIds: Set<string>;
  allSelected: boolean;
  someSelected: boolean;
  onToggleSelectAll: () => void;
  onToggleSelectOne: (id: string) => void;
  onRowClick: (item: NotificationEntry) => Promise<unknown>;
  onToggleStar: (id: string) => Promise<unknown>;
  onMarkRead: (id: string, isRead: boolean) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}) {
  return (
    <div className="divide-y divide-border/60 sm:hidden">
      <div className="flex items-center gap-2 bg-muted/20 px-3 py-2">
        <Checkbox
          checked={allSelected}
          indeterminate={someSelected}
          onCheckedChange={onToggleSelectAll}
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
            className={cn(
              "flex items-start gap-2.5 p-3 transition-colors",
              !item.isRead && "bg-muted/25",
              isSelected && "bg-muted/40",
            )}
          >
            <div className="flex h-6 shrink-0 items-center gap-1">
              <NotificationRowControls
                item={item}
                isSelected={isSelected}
                iconSize={14}
                onToggleSelect={onToggleSelectOne}
                onToggleStar={onToggleStar}
                onMarkRead={onMarkRead}
              />
              <span
                className={cn(
                  "ml-0.5 size-2 shrink-0 rounded-full",
                  !item.isRead ? "bg-destructive" : "bg-transparent",
                )}
                aria-hidden="true"
              />
            </div>

            <button
              type="button"
              onClick={() => void onRowClick(item)}
              className="min-w-0 flex-1 space-y-1 text-left cursor-pointer"
            >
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
            </button>

            <div className="flex shrink-0 items-center">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => void onDelete(item.id)}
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
  );
}

function NotificationsDesktopTable({
  displayedItems,
  selectedIds,
  allSelected,
  someSelected,
  onToggleSelectAll,
  onToggleSelectOne,
  onRowClick,
  onToggleStar,
  onMarkRead,
  onDelete,
}: {
  displayedItems: NotificationEntry[];
  selectedIds: Set<string>;
  allSelected: boolean;
  someSelected: boolean;
  onToggleSelectAll: () => void;
  onToggleSelectOne: (id: string) => void;
  onRowClick: (item: NotificationEntry) => Promise<unknown>;
  onToggleStar: (id: string) => Promise<unknown>;
  onMarkRead: (id: string, isRead: boolean) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}) {
  return (
    <div className="hidden sm:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-24 pl-3 pr-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={allSelected}
                  indeterminate={someSelected}
                  onCheckedChange={onToggleSelectAll}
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
                onClick={() => void onRowClick(item)}
                className={cn(
                  "cursor-pointer transition-colors",
                  !item.isRead && "bg-muted/25",
                  isSelected && "bg-muted/40",
                )}
              >
                <TableCell
                  className="w-24 pl-3 pr-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1">
                    <NotificationRowControls
                      item={item}
                      isSelected={isSelected}
                      iconSize={15}
                      onToggleSelect={onToggleSelectOne}
                      onToggleStar={onToggleStar}
                      onMarkRead={onMarkRead}
                    />
                  </div>
                </TableCell>

                <TableCell className="w-6 px-1 align-middle">
                  <div className="flex items-center justify-center">
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        !item.isRead ? "bg-destructive" : "bg-transparent",
                      )}
                      aria-hidden="true"
                    />
                  </div>
                </TableCell>

                <TableCell className="py-3 whitespace-normal">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                    <span
                      className={cn(
                        "text-foreground",
                        !item.isRead ? "font-semibold" : "font-medium",
                      )}
                    >
                      {item.title}
                    </span>
                    {item.body && (
                      <span className="text-muted-foreground">{item.body}</span>
                    )}
                  </div>
                </TableCell>

                <TableCell className="w-24 text-right text-xs whitespace-nowrap text-muted-foreground">
                  {formatRelativeTime(item.createdAt)}
                </TableCell>

                <TableCell
                  className="w-12 pr-3 text-right"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => void onDelete(item.id)}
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
  );
}

function useNotificationsPageController() {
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
    setSelectedIds(
      allSelected ? new Set() : new Set(displayedItems.map((i) => i.id)),
    );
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

  return {
    activeTab,
    setActiveTab,
    selectedIds,
    bulkBusy,
    items,
    unreadCount,
    readCount,
    displayedItems,
    isLoading,
    allSelected,
    someSelected,
    toggleSelectAll,
    toggleSelectOne,
    handleBulkMarkRead,
    handleBulkDelete,
    handleRowClick,
    markRead,
    toggleStar,
    markAllRead,
    deleteNotification,
  };
}

export function NotificationsPage() {
  const c = useNotificationsPageController();

  return (
    <WorkspacePageLayout
      title="Notifications"
      subtitle={
        c.unreadCount > 0
          ? `${c.unreadCount} unread notification${c.unreadCount === 1 ? "" : "s"}`
          : "All caught up"
      }
      contentClassName="p-4 sm:p-6"
      headerActions={
        <NotificationsHeaderActions
          selectedCount={c.selectedIds.size}
          unreadCount={c.unreadCount}
          bulkBusy={c.bulkBusy}
          onBulkMarkRead={c.handleBulkMarkRead}
          onBulkDelete={c.handleBulkDelete}
          onMarkAllRead={c.markAllRead}
        />
      }
    >
      <div className="space-y-4">
        <NotificationsFilterTabs
          activeTab={c.activeTab}
          onTabChange={c.setActiveTab}
          totalCount={c.items.length}
          readCount={c.readCount}
          unreadCount={c.unreadCount}
        />

        <div className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-xs">
          {c.isLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Loading notifications...
            </div>
          ) : c.displayedItems.length === 0 ? (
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
                {c.activeTab === "unread"
                  ? "You have read all your notifications."
                  : c.activeTab === "read"
                    ? "No read notifications yet."
                    : "Your notification inbox is empty."}
              </p>
            </div>
          ) : (
            <>
              <NotificationsMobileList
                displayedItems={c.displayedItems}
                selectedIds={c.selectedIds}
                allSelected={c.allSelected}
                someSelected={c.someSelected}
                onToggleSelectAll={c.toggleSelectAll}
                onToggleSelectOne={c.toggleSelectOne}
                onRowClick={c.handleRowClick}
                onToggleStar={c.toggleStar}
                onMarkRead={c.markRead}
                onDelete={c.deleteNotification}
              />
              <NotificationsDesktopTable
                displayedItems={c.displayedItems}
                selectedIds={c.selectedIds}
                allSelected={c.allSelected}
                someSelected={c.someSelected}
                onToggleSelectAll={c.toggleSelectAll}
                onToggleSelectOne={c.toggleSelectOne}
                onRowClick={c.handleRowClick}
                onToggleStar={c.toggleStar}
                onMarkRead={c.markRead}
                onDelete={c.deleteNotification}
              />
            </>
          )}
        </div>
      </div>
    </WorkspacePageLayout>
  );
}
