"use client";

import type { archestraApiTypes } from "@shared";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { ChevronDown, ChevronUp, MapPin, User } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { SearchInput } from "@/components/search-input";
import { TableFilters } from "@/components/table-filters";
import { TruncatedText } from "@/components/truncated-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { DateTimeRangePicker } from "@/components/ui/date-time-range-picker";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DEFAULT_TABLE_LIMIT } from "@/consts";
import { useAuditLogs } from "@/lib/audit-log.query";
import { useDateTimeRangePicker } from "@/lib/hooks/use-date-time-range-picker";
import { formatDate } from "@/lib/utils";
import { ErrorBoundary } from "../../_parts/error-boundary";

type AuditLogData =
  archestraApiTypes.GetAuditLogsResponses["200"]["data"][number];

function SortIcon({
  isSorted,
}: {
  isSorted:
    | NonNullable<archestraApiTypes.GetAuditLogsData["query"]>["sortDirection"]
    | false;
}) {
  const upArrow = <ChevronUp className="h-3 w-3" />;
  const downArrow = <ChevronDown className="h-3 w-3" />;
  if (isSorted === "asc") {
    return upArrow;
  }
  if (isSorted === "desc") {
    return downArrow;
  }
  return (
    <div className="text-muted-foreground/50 flex flex-col items-center">
      {upArrow}
      <span className="mt-[-4px]">{downArrow}</span>
    </div>
  );
}

function methodVariant(method: string) {
  switch (method) {
    case "DELETE":
      return "destructive";
    case "PATCH":
    case "PUT":
      return "secondary";
    default:
      return "default";
  }
}

function statusVariant(statusCode: number) {
  if (statusCode >= 400) {
    return "destructive";
  }
  if (statusCode >= 300) {
    return "secondary";
  }
  return "default";
}

export default function AuditLogsPage({
  initialData,
}: {
  initialData?: archestraApiTypes.GetAuditLogsResponses["200"];
}) {
  return (
    <ErrorBoundary>
      <AuditLogsTable initialData={initialData} />
    </ErrorBoundary>
  );
}

function AuditLogsTable({
  initialData,
}: {
  initialData?: archestraApiTypes.GetAuditLogsResponses["200"];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const startDateFromUrl = searchParams.get("startDate");
  const endDateFromUrl = searchParams.get("endDate");
  const searchFromUrl = searchParams.get("search");

  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: DEFAULT_TABLE_LIMIT,
  });
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);

  const updateUrlParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([key, value]) => {
        if (value === null || value === "") {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      });
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [searchParams, router, pathname],
  );

  const dateTimePicker = useDateTimeRangePicker({
    startDateFromUrl,
    endDateFromUrl,
    onDateRangeChange: useCallback(
      ({ startDate, endDate }) => {
        setPagination((prev) => ({ ...prev, pageIndex: 0 }));
        updateUrlParams({ startDate, endDate });
      },
      [updateUrlParams],
    ),
  });

  const sortBy = sorting[0]?.id;
  const sortDirection = sorting[0]?.desc ? "desc" : "asc";
  const apiSortBy: NonNullable<
    archestraApiTypes.GetAuditLogsData["query"]
  >["sortBy"] =
    sortBy === "actorUserId" ||
    sortBy === "method" ||
    sortBy === "resource" ||
    sortBy === "statusCode" ||
    sortBy === "createdAt"
      ? sortBy
      : undefined;

  const { data: auditLogsResponse, isFetching } = useAuditLogs({
    limit: pagination.pageSize,
    offset: pagination.pageIndex * pagination.pageSize,
    sortBy: apiSortBy,
    sortDirection,
    startDate: dateTimePicker.startDateParam,
    endDate: dateTimePicker.endDateParam,
    search: searchFromUrl || undefined,
    initialData,
  });

  const auditLogs = auditLogsResponse?.data ?? [];
  const paginationMeta = auditLogsResponse?.pagination;

  const columns = useMemo<ColumnDef<AuditLogData>[]>(
    () => [
      {
        id: "createdAt",
        header: ({ column }) => (
          <Button
            variant="ghost"
            className="h-auto !p-0 font-medium hover:bg-transparent"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Date
            <SortIcon isSorted={column.getIsSorted()} />
          </Button>
        ),
        cell: ({ row }) => (
          <div className="font-mono text-xs">
            {formatDate({ date: row.original.createdAt })}
          </div>
        ),
      },
      {
        id: "actorUserId",
        header: ({ column }) => (
          <Button
            variant="ghost"
            className="h-auto !p-0 font-medium hover:bg-transparent"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Actor
            <SortIcon isSorted={column.getIsSorted()} />
          </Button>
        ),
        cell: ({ row }) => {
          const displayName =
            row.original.actorName ||
            row.original.actorEmail ||
            row.original.actorUserId ||
            "Deleted user";
          return (
            <div className="flex max-w-[180px] flex-col gap-1">
              <Badge variant="outline" className="w-fit max-w-full text-xs">
                <User className="mr-1 h-3 w-3 shrink-0" />
                <span className="truncate">{displayName}</span>
              </Badge>
              {row.original.actorEmail && (
                <span className="truncate text-xs text-muted-foreground">
                  {row.original.actorEmail}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "action",
        header: "Action",
        cell: ({ row }) => (
          <div className="max-w-[180px]">
            <TruncatedText message={row.original.action} maxLength={40} />
          </div>
        ),
      },
      {
        id: "method",
        header: ({ column }) => (
          <Button
            variant="ghost"
            className="h-auto !p-0 font-medium hover:bg-transparent"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Method
            <SortIcon isSorted={column.getIsSorted()} />
          </Button>
        ),
        cell: ({ row }) => (
          <Badge
            variant={methodVariant(row.original.method)}
            className="text-xs whitespace-nowrap"
          >
            {row.original.method}
          </Badge>
        ),
      },
      {
        id: "resource",
        header: ({ column }) => (
          <Button
            variant="ghost"
            className="h-auto !p-0 font-medium hover:bg-transparent"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Resource
            <SortIcon isSorted={column.getIsSorted()} />
          </Button>
        ),
        cell: ({ row }) => (
          <div className="max-w-[180px] space-y-1">
            <Badge variant="secondary" className="max-w-full text-xs">
              <span className="truncate">{row.original.resource || "api"}</span>
            </Badge>
            {row.original.resourceId && (
              <div className="font-mono text-xs text-muted-foreground">
                <TruncatedText
                  message={row.original.resourceId}
                  maxLength={18}
                />
              </div>
            )}
          </div>
        ),
      },
      {
        id: "path",
        header: "Path",
        cell: ({ row }) => (
          <code className="block max-w-[240px] text-xs">
            <TruncatedText message={row.original.path} maxLength={48} />
          </code>
        ),
      },
      {
        id: "source",
        header: "Source",
        cell: ({ row }) => {
          const ipAddress = row.original.ipAddress || "-";
          const userAgent = row.original.userAgent || "-";
          return (
            <div className="max-w-[220px] space-y-1 text-xs">
              <div className="flex items-center gap-1 font-mono">
                <MapPin className="h-3 w-3 text-muted-foreground" />
                <span>{ipAddress}</span>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="text-muted-foreground">
                    <TruncatedText message={userAgent} maxLength={36} />
                  </div>
                </TooltipTrigger>
                <TooltipContent className="max-w-[360px] break-words">
                  {userAgent}
                </TooltipContent>
              </Tooltip>
            </div>
          );
        },
      },
      {
        id: "statusCode",
        header: ({ column }) => (
          <Button
            variant="ghost"
            className="h-auto !p-0 font-medium hover:bg-transparent"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Status
            <SortIcon isSorted={column.getIsSorted()} />
          </Button>
        ),
        cell: ({ row }) => (
          <Badge
            variant={statusVariant(row.original.statusCode)}
            className="text-xs whitespace-nowrap"
          >
            {row.original.statusCode}
          </Badge>
        ),
      },
    ],
    [],
  );

  const hasFilters = dateTimePicker.startDate !== undefined || !!searchFromUrl;

  const clearFilters = useCallback(() => {
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
    dateTimePicker.clearDateRange();
    updateUrlParams({
      startDate: null,
      endDate: null,
      search: null,
      page: "1",
    });
  }, [dateTimePicker, updateUrlParams]);

  return (
    <div className="space-y-4">
      <TableFilters>
        <SearchInput
          objectNamePlural="audit logs"
          searchFields={["actor", "action", "path", "source"]}
          paramName="search"
        />
        <DateTimeRangePicker
          startDate={dateTimePicker.startDate}
          endDate={dateTimePicker.endDate}
          isDialogOpen={dateTimePicker.isDateDialogOpen}
          tempStartDate={dateTimePicker.tempStartDate}
          tempEndDate={dateTimePicker.tempEndDate}
          displayText={dateTimePicker.getDateRangeDisplay()}
          onDialogOpenChange={dateTimePicker.setIsDateDialogOpen}
          onTempStartDateChange={dateTimePicker.setTempStartDate}
          onTempEndDateChange={dateTimePicker.setTempEndDate}
          onOpenDialog={dateTimePicker.openDateDialog}
          onApply={dateTimePicker.handleApplyDateRange}
        />
      </TableFilters>

      <DataTable
        columns={columns}
        data={auditLogs}
        hideSelectedCount
        pagination={
          paginationMeta
            ? {
                pageIndex: pagination.pageIndex,
                pageSize: pagination.pageSize,
                total: paginationMeta.total,
              }
            : undefined
        }
        manualPagination
        onPaginationChange={setPagination}
        manualSorting
        sorting={sorting}
        onSortingChange={setSorting}
        isLoading={isFetching}
        hasActiveFilters={hasFilters}
        emptyMessage="No audit log entries found."
        filteredEmptyMessage="No audit logs match your filters. Try adjusting your search."
        onClearFilters={clearFilters}
      />
    </div>
  );
}
