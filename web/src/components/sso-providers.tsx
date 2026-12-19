import { useQuery } from "@tanstack/react-query";
import { Button, CompanyIcon, Field, FieldSeparator } from "@platform/ui";

export interface SSOProviderPublic {
  id: string;
  slug?: string;
  kind: string;
  name: string;
  protocol?: string;
}

const EMPTY_SSO_PROVIDERS: SSOProviderPublic[] = [];

export function useSSOProviders() {
  return useQuery({
    queryKey: ["auth", "ssoProviders"],
    queryFn: async () => {
      const res = await fetch("/api/auth/sso/providers", {
        credentials: "include",
      });
      if (!res.ok) return EMPTY_SSO_PROVIDERS;
      const list = (await res.json()) as unknown;
      if (!Array.isArray(list)) return EMPTY_SSO_PROVIDERS;
      return list.filter(
        (item): item is SSOProviderPublic =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as SSOProviderPublic).id === "string" &&
          (item as SSOProviderPublic).id.length > 0 &&
          typeof (item as SSOProviderPublic).name === "string" &&
          (item as SSOProviderPublic).name.length > 0,
      );
    },
    retry: false,
  });
}

export function SSOProviderButtons({
  redirectTo = "/",
}: {
  redirectTo?: string;
}) {
  const { data: ssoProviders = EMPTY_SSO_PROVIDERS } = useSSOProviders();

  if (ssoProviders.length === 0) {
    return null;
  }

  return (
    <>
      <FieldSeparator>Or continue with</FieldSeparator>
      <Field>
        <div className="flex flex-col gap-2">
          {ssoProviders.map((provider) => {
            const key = provider.slug || provider.id;
            const loginUrl = `/api/auth/sso/${encodeURIComponent(key)}/login?redirect=${encodeURIComponent(redirectTo)}`;
            return (
              <Button
                key={provider.id}
                variant="outline"
                type="button"
                onClick={() => {
                  window.location.href = loginUrl;
                }}
              >
                <CompanyIcon name={provider.kind} size={16} />
                <span>Continue with {provider.name}</span>
              </Button>
            );
          })}
        </div>
      </Field>
    </>
  );
}
