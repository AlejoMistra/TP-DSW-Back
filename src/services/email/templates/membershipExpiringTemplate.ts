export interface MembershipExpirationEmailData {
  to: string;
  memberName: string;
  planName: string;
  expirationDate: Date;
  price: number;
  isExpired: boolean;
  portalUrl?: string;
  gymName?: string;
}

export interface BuiltEmailContent {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateEsAr(date: Date): string {
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

function formatPriceArs(price: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 2,
  }).format(price);
}

export function buildMembershipExpiringEmail(
  data: MembershipExpirationEmailData,
): BuiltEmailContent {
  const gymName = data.gymName?.trim() || 'MyGymManager';
  const formattedDate = formatDateEsAr(data.expirationDate);
  const formattedPrice = formatPriceArs(data.price);

  const safeGymName = escapeHtml(gymName);
  const safeMemberName = escapeHtml(data.memberName);
  const safePlanName = escapeHtml(data.planName);
  const safePortalUrl = data.portalUrl ? escapeHtml(data.portalUrl) : undefined;

  const subject = data.isExpired
    ? `Tu membresía en ${gymName} ha vencido`
    : `Tu membresía en ${gymName} está próxima a vencer`;

  const headline = data.isExpired
    ? 'Tu membresía se encuentra vencida'
    : 'Tu membresía está próxima a vencer';

  const statusMessage = data.isExpired
    ? `Te informamos que tu membresía correspondiente al plan ${data.planName} venció el ${formattedDate}.`
    : `Te recordamos que tu membresía correspondiente al plan ${data.planName} vence el ${formattedDate}.`;

  const statusMessageHtml = data.isExpired
    ? `Te informamos que tu membresía correspondiente al plan <strong>${safePlanName}</strong> venció el <strong>${formattedDate}</strong>.`
    : `Te recordamos que tu membresía correspondiente al plan <strong>${safePlanName}</strong> vence el <strong>${formattedDate}</strong>.`;

  const actionNote = data.isExpired
    ? 'Acercate a recepción o ingresá al portal para renovar tu cuota y retomar tus entrenamientos sin inconvenientes.'
    : 'Podés acercarte a recepción para renovarla a tiempo y continuar entrenando sin interrupciones.';

  const portalSectionHtml = safePortalUrl
    ? `
      <div style="margin: 24px 0; text-align: center;">
        <a href="${safePortalUrl}"
           style="display: inline-block; background-color: #18181b; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 24px; border-radius: 6px;">
          Ingresar al portal
        </a>
      </div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 560px; background-color: #ffffff; border-radius: 10px; border: 1px solid #e4e4e7; overflow: hidden;">
          <tr>
            <td style="background-color: #18181b; padding: 20px 28px;">
              <p style="margin: 0; color: #ffffff; font-size: 18px; font-weight: 700; letter-spacing: 0.2px;">${safeGymName}</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px;">
              <h1 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 700; color: #18181b;">${headline}</h1>
              <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.5; color: #3f3f46;">
                Hola <strong>${safeMemberName}</strong>,
              </p>
              <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.5; color: #3f3f46;">
                ${statusMessageHtml}
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; margin-bottom: 20px;">
                <tr>
                  <td style="padding: 14px 18px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size: 14px;">
                      <tr>
                        <td style="padding: 4px 0; color: #71717a;">Plan</td>
                        <td align="right" style="padding: 4px 0; font-weight: 600; color: #18181b;">${safePlanName}</td>
                      </tr>
                      <tr>
                        <td style="padding: 4px 0; color: #71717a;">${data.isExpired ? 'Fecha de vencimiento' : 'Próximo vencimiento'}</td>
                        <td align="right" style="padding: 4px 0; font-weight: 600; color: #18181b;">${formattedDate}</td>
                      </tr>
                      <tr>
                        <td style="padding: 4px 0; color: #71717a;">Valor del plan</td>
                        <td align="right" style="padding: 4px 0; font-weight: 600; color: #18181b;">${formattedPrice}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
              <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #52525b;">
                ${actionNote}
              </p>
              ${portalSectionHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color: #fafafa; border-top: 1px solid #e4e4e7; padding: 16px 28px; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #71717a;">
                Este es un mensaje automático de ${safeGymName}. Por favor no respondas a este correo.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `${gymName} - ${headline}`,
    '',
    `Hola ${data.memberName},`,
    '',
    statusMessage,
    '',
    `Plan: ${data.planName}`,
    `${data.isExpired ? 'Fecha de vencimiento' : 'Próximo vencimiento'}: ${formattedDate}`,
    `Valor del plan: ${formattedPrice}`,
    '',
    actionNote,
  ];

  if (data.portalUrl) {
    textLines.push('', `Ingresar al portal: ${data.portalUrl}`);
  }

  return {
    subject,
    html,
    text: textLines.join('\n'),
  };
}

