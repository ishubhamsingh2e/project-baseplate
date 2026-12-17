import type { ComponentType, SVGProps } from "react"
import {
  AmazonWebServicesDark,
  AmazonWebServicesLight,
  AnthropicDark,
  AnthropicLight,
  AppleDark,
  AppleLight,
  Cloudflare,
  Discord,
  Docker,
  Figma,
  GitHubDark,
  GitHubLight,
  Google,
  GoogleCloud,
  GoogleDrive,
  GoogleSheets,
  Linear,
  Microsoft,
  MicrosoftAzure,
  MicrosoftExcel,
  MicrosoftTeams,
  Notion,
  OpenAIDark,
  OpenAILight,
  PostgreSQL,
  Redis,
  Shopify,
  Slack,
  Stripe,
  VercelDark,
  VercelLight,
  WhatsApp,
  Zoom,
} from "@ridemountainpig/svgl-react"
import { Building } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

type SvgComponent = ComponentType<SVGProps<SVGSVGElement>>

interface CompanyIconEntry {
  light: SvgComponent
  dark?: SvgComponent
}

const COMPANY_ICONS = {
  aws: { light: AmazonWebServicesLight, dark: AmazonWebServicesDark },
  anthropic: { light: AnthropicLight, dark: AnthropicDark },
  apple: { light: AppleLight, dark: AppleDark },
  azure: { light: MicrosoftAzure },
  cloudflare: { light: Cloudflare },
  discord: { light: Discord },
  docker: { light: Docker },
  excel: { light: MicrosoftExcel },
  figma: { light: Figma },
  github: { light: GitHubLight, dark: GitHubDark },
  google: { light: Google },
  "google-cloud": { light: GoogleCloud },
  "google-drive": { light: GoogleDrive },
  "google-sheets": { light: GoogleSheets },
  linear: { light: Linear },
  microsoft: { light: Microsoft },
  "microsoft-teams": { light: MicrosoftTeams },
  notion: { light: Notion },
  openai: { light: OpenAILight, dark: OpenAIDark },
  postgresql: { light: PostgreSQL },
  redis: { light: Redis },
  shopify: { light: Shopify },
  slack: { light: Slack },
  stripe: { light: Stripe },
  vercel: { light: VercelLight, dark: VercelDark },
  whatsapp: { light: WhatsApp },
  zoom: { light: Zoom },
} as const satisfies Record<string, CompanyIconEntry>

export type CompanyIconName = keyof typeof COMPANY_ICONS

export interface CompanyIconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: CompanyIconName | (string & {})
  size?: number | string
}

/**
 * Renders a tree-shaken brand/company logo from `@ridemountainpig/svgl-react`,
 * automatically switching between light and dark SVG variants when available.
 * For any brand not in this curated map, import directly from `@ridemountainpig/svgl-react`.
 */
export function CompanyIcon({ name, size = 20, className, ...props }: CompanyIconProps) {
  const key = name.toLowerCase().trim() as CompanyIconName
  const entry = COMPANY_ICONS[key]

  if (!entry) {
    return (
      <Building
        size={typeof size === "number" ? size : 20}
        className={cn("shrink-0 text-muted-foreground", className)}
        aria-hidden="true"
      />
    )
  }

  const LightIcon = entry.light
  const DarkIcon = "dark" in entry ? entry.dark : undefined

  if (DarkIcon) {
    return (
      <>
        <LightIcon
          width={size}
          height={size}
          className={cn("shrink-0 dark:hidden", className)}
          aria-hidden="true"
          {...props}
        />
        <DarkIcon
          width={size}
          height={size}
          className={cn("hidden shrink-0 dark:inline-block", className)}
          aria-hidden="true"
          {...props}
        />
      </>
    )
  }

  return (
    <LightIcon
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      aria-hidden="true"
      {...props}
    />
  )
}
