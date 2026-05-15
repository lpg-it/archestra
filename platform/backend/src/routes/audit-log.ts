import {
  createPaginatedResponseSchema,
  PaginationQuerySchema,
  RouteId,
} from "@shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { AuditLogModel } from "@/models";
import {
  constructResponseSchema,
  createSortingQuerySchema,
  SelectAuditLogSchema,
} from "@/types";

const auditLogRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    "/api/audit-logs",
    {
      schema: {
        operationId: RouteId.GetAuditLogs,
        description: "Get organization audit logs with pagination and sorting",
        tags: ["Audit Log"],
        querystring: z
          .object({
            startDate: z
              .string()
              .datetime()
              .optional()
              .describe("Filter by start date (ISO 8601 format)"),
            endDate: z
              .string()
              .datetime()
              .optional()
              .describe("Filter by end date (ISO 8601 format)"),
            search: z
              .string()
              .optional()
              .describe(
                "Free-text search across actor, action, path, resource, IP address, and user agent",
              ),
          })
          .merge(PaginationQuerySchema)
          .merge(
            createSortingQuerySchema([
              "createdAt",
              "actorUserId",
              "method",
              "resource",
              "statusCode",
            ] as const),
          ),
        response: constructResponseSchema(
          createPaginatedResponseSchema(SelectAuditLogSchema),
        ),
      },
    },
    async (
      {
        organizationId,
        query: {
          startDate,
          endDate,
          search,
          limit,
          offset,
          sortBy,
          sortDirection,
        },
      },
      reply,
    ) => {
      return reply.send(
        await AuditLogModel.findAllPaginated({
          organizationId,
          pagination: { limit, offset },
          sorting: { sortBy, sortDirection },
          filters: {
            startDate: startDate ? new Date(startDate) : undefined,
            endDate: endDate ? new Date(endDate) : undefined,
            search: search || undefined,
          },
        }),
      );
    },
  );
};

export default auditLogRoutes;
