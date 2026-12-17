import { ClientError, GraphQLClient } from "graphql-request";
import { notifyUnauthorized } from "./auth";

export function getCSRFCookie(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)bp_csrf=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

/**
 * Creates a graphql-request client targeting /graphql/{moduleId}
 * with session cookies and automatic X-CSRF-Token header propagation.
 */
export function createGraphQLClient(moduleId: string): GraphQLClient {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost";
  return new GraphQLClient(`${origin}/graphql/${moduleId}`, {
    credentials: "include",
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers);
      const csrf = getCSRFCookie();
      if (csrf && !headers.has("X-CSRF-Token")) {
        headers.set("X-CSRF-Token", csrf);
      }
      const res = await fetch(input, {
        ...init,
        headers,
        credentials: "include",
      });
      if (res.status === 401) {
        notifyUnauthorized();
      }
      return res;
    },
  });
}

/**
 * Executes a GraphQL operation against /graphql/{moduleId} using createGraphQLClient,
 * triggering notifyUnauthorized() on HTTP 401 or GraphQL UNAUTHENTICATED errors.
 */
export async function executeGraphQL<TData = unknown>(
  moduleId: string,
  query: string,
  variables?: Record<string, unknown>,
): Promise<TData> {
  const client = createGraphQLClient(moduleId);
  try {
    return await client.request<TData>(query, variables);
  } catch (err) {
    if (err instanceof ClientError) {
      const status = err.response?.status;
      const unauth = err.response?.errors?.some(
        (e) =>
          (e as { extensions?: { code?: string } }).extensions?.code ===
          "UNAUTHENTICATED",
      );
      if (status === 401 || unauth) {
        notifyUnauthorized();
      }
    }
    throw err;
  }
}
