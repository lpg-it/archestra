import { RouteId } from "@shared";
import db, { schema } from "@/database";
import { createFastifyInstance } from "@/server";
import { afterEach, beforeEach, describe, expect, test } from "@/test";
import type { User } from "@/types";
import auditLogPlugin from "./audit-log";

describe("audit log plugin", () => {
  let app: ReturnType<typeof createFastifyInstance>;
  let user: User;
  let organizationId: string;

  beforeEach(async ({ makeAdmin, makeMember, makeOrganization }) => {
    user = await makeAdmin();
    const organization = await makeOrganization();
    organizationId = organization.id;
    await makeMember(user.id, organizationId, { role: "admin" });

    app = createFastifyInstance();
    app.addHook("onRequest", async (request) => {
      (request as typeof request & { user: User }).user = user;
      (request as typeof request & { organizationId: string }).organizationId =
        organizationId;
    });
    await app.register(auditLogPlugin);

    app.post(
      "/api/widgets/:widgetId",
      { schema: { operationId: RouteId.CreateAgent } },
      async (_request, reply) => reply.code(201).send({ ok: true }),
    );
    app.get("/api/widgets", async () => ({ ok: true }));
    app.post("/api/audit-logs", async () => ({ ok: true }));
  });

  afterEach(async () => {
    await app.close();
  });

  test("records mutating API requests with actor and source details", async () => {
    const widgetId = crypto.randomUUID();
    const response = await app.inject({
      method: "POST",
      url: `/api/widgets/${widgetId}?debug=true`,
      headers: {
        "user-agent": "AuditTest/1.0",
        "x-forwarded-for": "203.0.113.9, 10.0.0.1",
      },
    });

    expect(response.statusCode).toBe(201);

    const [auditLog] = await db.select().from(schema.auditLogsTable);
    expect(auditLog).toMatchObject({
      organizationId,
      actorUserId: user.id,
      routeId: RouteId.CreateAgent,
      action: "create agent",
      method: "POST",
      path: `/api/widgets/${widgetId}`,
      resource: "widgets",
      resourceId: widgetId,
      ipAddress: "203.0.113.9",
      userAgent: "AuditTest/1.0",
      statusCode: 201,
    });
  });

  test("does not record read requests or audit log writes", async () => {
    await app.inject({ method: "GET", url: "/api/widgets" });
    await app.inject({ method: "POST", url: "/api/audit-logs" });

    const auditLogs = await db.select().from(schema.auditLogsTable);
    expect(auditLogs).toHaveLength(0);
  });
});
