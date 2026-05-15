import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";
import { schema } from "@/database";

export const SelectAuditLogSchema = createSelectSchema(
  schema.auditLogsTable,
).extend({
  actorName: z.string().nullable(),
  actorEmail: z.string().nullable(),
});

export const InsertAuditLogSchema = createInsertSchema(schema.auditLogsTable);

export type AuditLog = z.infer<typeof SelectAuditLogSchema>;
export type InsertAuditLog = z.infer<typeof InsertAuditLogSchema>;
