import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import logger from "@/logging";
import { AuditLogModel } from "@/models";

const AUDITED_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getPathWithoutQuery(url: string) {
  return url.split("?")[0] || url;
}

function getClientIp(request: FastifyRequest) {
  const forwardedFor = request.headers["x-forwarded-for"];
  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    return forwardedFor.split(",")[0]?.trim() || null;
  }

  const realIp = request.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }

  return request.ip || null;
}

function humanizeRouteId(routeId: string | null) {
  if (!routeId) {
    return null;
  }

  return routeId
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase();
}

function extractResource(path: string) {
  const apiPath = path.replace(/^\/api\/?/, "");
  const segments = apiPath.split("/").filter(Boolean);
  const resource = segments[0] ?? null;
  const resourceId = segments.find((segment) => UUID_PATTERN.test(segment));

  return { resource, resourceId: resourceId ?? null };
}

function shouldAuditRequest(request: FastifyRequest) {
  const path = getPathWithoutQuery(request.url);
  return (
    AUDITED_METHODS.has(request.method) &&
    path.startsWith("/api/") &&
    !path.startsWith("/api/audit-logs") &&
    !!request.user?.id &&
    !!request.organizationId
  );
}

const auditLogPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onResponse", async (request, reply) => {
    if (!shouldAuditRequest(request)) {
      return;
    }

    const path = getPathWithoutQuery(request.url);
    const routeId =
      typeof request.routeOptions.schema?.operationId === "string"
        ? request.routeOptions.schema.operationId
        : null;
    const { resource, resourceId } = extractResource(path);
    const action = humanizeRouteId(routeId) ?? request.method.toLowerCase();

    try {
      await AuditLogModel.create({
        organizationId: request.organizationId,
        actorUserId: request.user.id,
        routeId,
        action,
        method: request.method,
        path,
        resource,
        resourceId,
        ipAddress: getClientIp(request),
        userAgent:
          typeof request.headers["user-agent"] === "string"
            ? request.headers["user-agent"]
            : null,
        statusCode: reply.statusCode,
      });
    } catch (error) {
      logger.warn(
        { error: error instanceof Error ? error.message : String(error) },
        "Failed to write audit log entry",
      );
    }
  });
};

export default fp(auditLogPlugin);
