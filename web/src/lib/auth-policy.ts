import { useQuery } from "@tanstack/react-query";

export interface PublicAuthPolicy {
  allowSelfSignup: boolean;
}

export const PUBLIC_AUTH_POLICY_QUERY_KEY = ["auth", "publicPolicy"] as const;

export function usePublicAuthPolicy() {
  return useQuery<PublicAuthPolicy>({
    queryKey: PUBLIC_AUTH_POLICY_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch("/api/auth/policy", {
        credentials: "include",
      });
      if (!res.ok) return { allowSelfSignup: false };
      const data = (await res.json()) as Partial<PublicAuthPolicy> | null;
      return {
        allowSelfSignup: Boolean(data?.allowSelfSignup),
      };
    },
    staleTime: 60_000,
    retry: false,
  });
}
