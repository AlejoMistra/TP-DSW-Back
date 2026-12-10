export interface EmailConfig {
  brevoApiKey?: string;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromAddress: string;
  portalUrl?: string;
  isConfigured: boolean;
}

function getPrimaryPortalUrl(): string | undefined {
  const raw = process.env.FRONTEND_URL?.trim();
  if (!raw) return undefined;

  const firstOrigin = raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .find(Boolean);

  return firstOrigin || undefined;
}

export function getEmailConfig(): EmailConfig {
  const brevoApiKey = process.env.BREVO_API_KEY?.trim() || '';
  const host = process.env.SMTP_HOST?.trim() || '';
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  const fromName = process.env.EMAIL_FROM_NAME?.trim() || 'MyGymManager';
  const fromAddress =
    process.env.EMAIL_FROM_ADDRESS?.trim() ||
    user ||
    'no-reply@mygymmanager.local';
  const portalUrl = getPrimaryPortalUrl();
  const isConfigured = Boolean(brevoApiKey || (host && user && pass));

  return {
    brevoApiKey,
    host,
    port,
    secure,
    user,
    pass,
    fromName,
    fromAddress,
    portalUrl,
    isConfigured,
  };
}
