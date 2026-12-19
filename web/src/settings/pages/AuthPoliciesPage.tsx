import { useQueryClient } from "@tanstack/react-query";
import { SettingsFormPage } from "../components/SettingsFormPage";
import { systemGraphQL, type AuthPolicy } from "../api";
import { PUBLIC_AUTH_POLICY_QUERY_KEY } from "../../lib/auth-policy";

export function AuthPoliciesPage() {
  const queryClient = useQueryClient();
  return (
    <SettingsFormPage<AuthPolicy>
      title="Authentication Policies"
      description="Password requirements, MFA enforcement, session lifetimes, and self-registration"
      queryKey="auth-policies"
      load={async () => {
        const res = await systemGraphQL<{ authPolicy: AuthPolicy }>(
          `query AuthPolicy {
            authPolicy {
              minPasswordLength
              minPasswordLengthMfa
              passwordExpiryDays
              requireMfa
              sessionIdleMinutes
              sessionMaxHours
              allowSelfSignup
            }
          }`,
        );
        return res.authPolicy;
      }}
      save={async (payload) => {
        const res = await systemGraphQL(
          `mutation UpdateAuthPolicy($input: AuthPolicyInput!) {
            updateAuthPolicy(input: $input)
          }`,
          { input: payload },
        );
        await queryClient.invalidateQueries({
          queryKey: PUBLIC_AUTH_POLICY_QUERY_KEY,
        });
        return res;
      }}
      writePermission="auth.policies.write"
      buildFieldsets={(_data, canWrite) => [
        {
          id: "passwords",
          title: "Password Policy",
          description: "Applied when creating or rotating user passwords.",
          fields: [
            {
              name: "minPasswordLength",
              label: "Min Password Length (No MFA)",
              type: "number",
              min: 8,
              max: 128,
              disabled: !canWrite,
              validation: { required: true, min: 8, max: 128 },
            },
            {
              name: "minPasswordLengthMfa",
              label: "Min Password Length (With MFA)",
              type: "number",
              min: 8,
              max: 128,
              disabled: !canWrite,
              validation: { required: true, min: 8, max: 128 },
            },
            {
              name: "passwordExpiryDays",
              label: "Password Expiry (Days, 0 = Never)",
              type: "number",
              min: 0,
              max: 3650,
              disabled: !canWrite,
            },
            {
              name: "requireMfa",
              label: "Require MFA for All Users",
              description: "Enforce TOTP second factor at login.",
              type: "switch",
              disabled: !canWrite,
            },
          ],
        },
        {
          id: "sessions",
          title: "Sessions & Registration",
          fields: [
            {
              name: "sessionIdleMinutes",
              label: "Session Idle Timeout (Minutes)",
              type: "number",
              min: 5,
              max: 10080,
              disabled: !canWrite,
              validation: { required: true, min: 5 },
            },
            {
              name: "sessionMaxHours",
              label: "Max Session Lifetime (Hours)",
              type: "number",
              min: 1,
              max: 720,
              disabled: !canWrite,
              validation: { required: true, min: 1 },
            },
            {
              name: "allowSelfSignup",
              label: "Allow Self-Service Sign Up",
              description: "Permit new users to register from /signup.",
              type: "switch",
              disabled: !canWrite,
            },
          ],
        },
      ]}
    />
  );
}
