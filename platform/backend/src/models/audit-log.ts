import type { PaginationQuery } from "@shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gte,
  ilike,
  lte,
  or,
  type SQL,
} from "drizzle-orm";
import db, { schema } from "@/database";
import {
  createPaginatedResult,
  type PaginatedResult,
} from "@/database/utils/pagination";
import type { AuditLog, InsertAuditLog, SortingQuery } from "@/types";
import { escapeLikePattern } from "@/utils/sql-search";

type AuditLogFilters = {
  startDate?: Date;
  endDate?: Date;
  search?: string;
};

function buildAuditLogSearchCondition(search: string) {
  const searchPattern = `%${escapeLikePattern(search)}%`;
  return or(
    ilike(schema.auditLogsTable.action, searchPattern),
    ilike(schema.auditLogsTable.method, searchPattern),
    ilike(schema.auditLogsTable.path, searchPattern),
    ilike(schema.auditLogsTable.routeId, searchPattern),
    ilike(schema.auditLogsTable.resource, searchPattern),
    ilike(schema.auditLogsTable.resourceId, searchPattern),
    ilike(schema.auditLogsTable.ipAddress, searchPattern),
    ilike(schema.auditLogsTable.userAgent, searchPattern),
    ilike(schema.usersTable.name, searchPattern),
    ilike(schema.usersTable.email, searchPattern),
  );
}

class AuditLogModel {
  static async create(data: InsertAuditLog) {
    const [auditLog] = await db
      .insert(schema.auditLogsTable)
      .values(data)
      .returning();

    return auditLog;
  }

  static async findAllPaginated({
    organizationId,
    pagination,
    sorting,
    filters,
  }: {
    organizationId: string;
    pagination: PaginationQuery;
    sorting?: SortingQuery;
    filters?: AuditLogFilters;
  }): Promise<PaginatedResult<AuditLog>> {
    const conditions: SQL[] = [
      eq(schema.auditLogsTable.organizationId, organizationId),
    ];

    if (filters?.startDate) {
      conditions.push(gte(schema.auditLogsTable.createdAt, filters.startDate));
    }
    if (filters?.endDate) {
      conditions.push(lte(schema.auditLogsTable.createdAt, filters.endDate));
    }
    if (filters?.search) {
      const searchCondition = buildAuditLogSearchCondition(filters.search);
      if (searchCondition) {
        conditions.push(searchCondition);
      }
    }

    const whereClause = and(...conditions);
    const orderByClause = AuditLogModel.getOrderByClause(sorting);

    const [data, [{ total }]] = await Promise.all([
      db
        .select({
          ...getTableColumns(schema.auditLogsTable),
          actorName: schema.usersTable.name,
          actorEmail: schema.usersTable.email,
        })
        .from(schema.auditLogsTable)
        .leftJoin(
          schema.usersTable,
          eq(schema.auditLogsTable.actorUserId, schema.usersTable.id),
        )
        .where(whereClause)
        .orderBy(orderByClause)
        .limit(pagination.limit)
        .offset(pagination.offset),
      db
        .select({ total: count() })
        .from(schema.auditLogsTable)
        .leftJoin(
          schema.usersTable,
          eq(schema.auditLogsTable.actorUserId, schema.usersTable.id),
        )
        .where(whereClause),
    ]);

    return createPaginatedResult(data as AuditLog[], Number(total), pagination);
  }

  private static getOrderByClause(sorting?: SortingQuery) {
    const direction = sorting?.sortDirection === "asc" ? asc : desc;

    switch (sorting?.sortBy) {
      case "actorUserId":
        return direction(schema.auditLogsTable.actorUserId);
      case "method":
        return direction(schema.auditLogsTable.method);
      case "resource":
        return direction(schema.auditLogsTable.resource);
      case "statusCode":
        return direction(schema.auditLogsTable.statusCode);
      case "createdAt":
        return direction(schema.auditLogsTable.createdAt);
      default:
        return desc(schema.auditLogsTable.createdAt);
    }
  }
}

export default AuditLogModel;
