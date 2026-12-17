# shadcn/ui Forms & Validation Rules

## 1. Schema-Driven Forms
Every non-trivial user input must be defined with a Zod validation schema:
```tsx
import { z } from "zod"

export const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  rememberMe: z.boolean().default(false),
})

export type LoginFormValues = z.infer<typeof loginSchema>
```

## 2. React Hook Form Integration
Wire the schema into `react-hook-form` using `@hookform/resolvers/zod`:
```tsx
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

const form = useForm<LoginFormValues>({
  resolver: zodResolver(loginSchema),
  defaultValues: {
    email: "",
    password: "",
    rememberMe: false,
  },
})
```

## 3. Accessible Error Feedback
- Validation errors must be programmatically associated with inputs via `aria-describedby` or standard form error primitives.
- Highlight input borders with `aria-invalid:border-destructive` and show the error message in `text-xs text-destructive`.
