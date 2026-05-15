import {
  archestraApiSdk,
  type archestraApiTypes,
  type ErrorExtended,
} from "@shared";
import { ServerErrorFallback } from "@/components/error-fallback";
import { DEFAULT_TABLE_LIMIT } from "@/consts";
import { handleApiError } from "@/lib/utils";
import { getServerApiHeaders } from "@/lib/utils/server";
import AuditLogsPage from "./page.client";

export const dynamic = "force-dynamic";

export default async function AuditLogsPageServer() {
  let initialData: archestraApiTypes.GetAuditLogsResponses["200"] = {
    data: [],
    pagination: {
      currentPage: 1,
      limit: DEFAULT_TABLE_LIMIT,
      total: 0,
      totalPages: 0,
      hasNext: false,
      hasPrev: false,
    },
  };

  try {
    const headers = await getServerApiHeaders();
    const auditLogsResponse = await archestraApiSdk.getAuditLogs({
      headers,
      query: {
        limit: DEFAULT_TABLE_LIMIT,
        offset: 0,
        sortBy: "createdAt",
        sortDirection: "desc",
      },
    });

    if (auditLogsResponse.error) {
      handleApiError(auditLogsResponse.error);
    }

    initialData = auditLogsResponse.data || initialData;
  } catch (error) {
    return <ServerErrorFallback error={error as ErrorExtended} />;
  }

  return <AuditLogsPage initialData={initialData} />;
}
