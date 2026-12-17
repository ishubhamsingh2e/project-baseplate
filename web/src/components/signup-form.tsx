import * as React from "react";
import { Link } from "react-router";
import {
  Button,
  CompanyIcon,
  Field,
  FieldDescription,
  FieldSeparator,
  FormEngine,
  toast,
  type FormFieldConfig,
} from "@platform/ui";

interface SignupValues {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

const signupFields: FormFieldConfig<SignupValues>[] = [
  {
    name: "name",
    label: "Full Name",
    type: "text",
    placeholder: "John Doe",
    required: true,
    validation: {
      required: "Full name is required.",
    },
  },
  {
    name: "email",
    label: "Email",
    type: "email",
    placeholder: "m@example.com",
    required: true,
    validation: {
      required: "Email is required.",
      email: "Please enter a valid email address.",
    },
  },
  {
    name: "password",
    label: "Password",
    type: "password",
    required: true,
    showStrengthMeter: true,
    validation: {
      required: "Password is required.",
      minLength: {
        value: 8,
        message: "Password must be at least 8 characters.",
      },
    },
  },
  {
    name: "confirmPassword",
    label: "Confirm Password",
    type: "password",
    required: true,
    validation: {
      required: "Please confirm your password.",
    },
  },
];

export function SignupForm({ className }: { className?: string }) {
  return (
    <FormEngine<any, SignupValues>
      fields={signupFields}
      defaultValues={{
        name: "",
        email: "",
        password: "",
        confirmPassword: "",
      }}
      view="plain"
      orientation="vertical"
      density="compact"
      syncWithUrl={false}
      showRequiredIndicator={false}
      className={className}
      onSubmit={({ data }) => {
        if (data.password !== data.confirmPassword) {
          throw new Error("Passwords do not match.");
        }
        throw new Error(
          "Self-service registration is not enabled on this workspace.",
        );
      }}
      header={
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold text-foreground">
            Create your account
          </h1>
          <p className="text-sm text-balance text-muted-foreground">
            Create a workspace account to access modules, reports, and team
            workflows
          </p>
        </div>
      }
      footer={({ isSubmitting }) => (
        <div className="flex flex-col gap-6">
          <Field>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating account..." : "Create Account"}
            </Button>
          </Field>
          <FieldSeparator>Or continue with</FieldSeparator>
          <Field>
            <Button
              variant="outline"
              type="button"
              onClick={() =>
                toast.info("GitHub SSO is not configured for this workspace.")
              }
            >
              <CompanyIcon name="github" size={16} />
              Sign up with GitHub
            </Button>
            <FieldDescription className="text-center">
              Already have an account?{" "}
              <Link
                to="/login"
                className="text-foreground underline underline-offset-4 hover:text-primary"
              >
                Sign in
              </Link>
            </FieldDescription>
          </Field>
        </div>
      )}
    />
  );
}
