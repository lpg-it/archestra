import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import organizationsTable from "./organization";
import usersTable from "./user";

const auditLogsTable = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    routeId: varchar("route_id", { length: 255 }),
    action: varchar("action", { length: 255 }).notNull(),
    method: varchar("method", { length: 16 }).notNull(),
    path: text("path").notNull(),
    resource: varchar("resource", { length: 255 }),
    resourceId: text("resource_id"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    statusCode: integer("status_code").notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => ({
    organizationCreatedAtIdx: index(
      "audit_logs_organization_id_created_at_idx",
    ).on(table.organizationId, table.createdAt),
    actorUserIdIdx: index("audit_logs_actor_user_id_idx").on(table.actorUserId),
    resourceIdx: index("audit_logs_resource_idx").on(table.resource),
  }),
);

export default auditLogsTable;
