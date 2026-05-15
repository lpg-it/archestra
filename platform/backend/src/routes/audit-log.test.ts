import db, { schema } from "@/database";
import type { FastifyInstanceWithZod } from "@/server";
import { createFastifyInstance } from "@/server";
import { afterEach, beforeEach, describe, expect, test } from "@/test";
import type { User } from "@/types";

describe("audit log routes", () => {
  let app: FastifyInstanceWithZod;
  let user: User;
  let organizationId: string;
  let otherOrganizationId: string;

  beforeEach(async ({ makeAdmin, makeMember, makeOrganization }) => {
    user = await makeAdmin({
      name: "Audit Admin",
      email: "audit-admin@example.com",
    });
    const organization = await makeOrganization();
    const otherOrganization = await makeOrganization();
    organizationId = organization.id;
    otherOrganizationId = otherOrganization.id;
    await makeMember(user.id, organizationId, { role: "admin" });

    app = createFastifyInstance();
    app.addHook("onRequest", async (request) => {
      (request as typeof request & { user: User }).user = user;
      (request as typeof request & { organizationId: string }).organizationId =
        organizationId;
    });

    const { default: auditLogRoutes } = await import("./audit-log");
    await app.register(auditLogRoutes);
  });

  afterEach(async () => {
    await app.close();
  });

  test("returns paginated audit logs for the active organization", async () => {
    await db.insert(schema.auditLogsTable).values([
      {
        organizationId,
        actorUserId: user.id,
        routeId: "createAgent",
        action: "create agent",
        method: "POST",
        path: "/api/agents",
        resource: "agents",
        statusCode: 201,
        ipAddress: "203.0.113.9",
        userAgent: "AuditTest/1.0",
      },
      {
        organizationId: otherOrganizationId,
        actorUserId: user.id,
        routeId: "deleteAgent",
        action: "delete agent",
        method: "DELETE",
        path: "/api/agents/other",
        resource: "agents",
        statusCode: 200,
      },
    ]);

    const response = await app.inject({
      method: "GET",
      url: "/api/audit-logs?limit=10&offset=0",
    });
    const payload = response.json();

    expect(response.statusCode).toBe(200);
    expect(payload.pagination).toMatchObject({
      currentPage: 1,
      limit: 10,
      total: 1,
      hasNext: false,
      hasPrev: false,
    });
    expect(payload.data).toHaveLength(1);
    expect(payload.data[0]).toMatchObject({
      actorName: "Audit Admin",
      actorEmail: "audit-admin@example.com",
      action: "create agent",
      method: "POST",
      path: "/api/agents",
      resource: "agents",
      ipAddress: "203.0.113.9",
      userAgent: "AuditTest/1.0",
      statusCode: 201,
    });
  });

  test("searches audit logs by actor and source fields", async () => {
    await db.insert(schema.auditLogsTable).values([
      {
        organizationId,
        actorUserId: user.id,
        action: "update team",
        method: "PATCH",
        path: "/api/teams/team-1",
        resource: "teams",
        statusCode: 200,
        ipAddress: "198.51.100.10",
        userAgent: "AuditSearch/1.0",
      },
      {
        organizationId,
        actorUserId: user.id,
        action: "create agent",
        method: "POST",
        path: "/api/agents",
        resource: "agents",
        statusCode: 201,
        ipAddress: "203.0.113.9",
        userAgent: "OtherAgent/1.0",
      },
    ]);

    const response = await app.inject({
      method: "GET",
      url: "/api/audit-logs?limit=10&offset=0&search=AuditSearch",
    });
    const payload = response.json();

    expect(response.statusCode).toBe(200);
    expect(payload.pagination.total).toBe(1);
    expect(payload.data[0]).toMatchObject({
      action: "update team",
      userAgent: "AuditSearch/1.0",
    });
  });
});
