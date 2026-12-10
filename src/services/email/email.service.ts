import nodemailer, { type Transporter } from 'nodemailer';
import { getEmailConfig, type EmailConfig } from '../../config/email.config.js';
import {
  buildMembershipExpiringEmail,
  type MembershipExpirationEmailData,
} from './templates/membershipExpiringTemplate.js';

export type SendExpirationEmailPayload = Omit<
  MembershipExpirationEmailData,
  'portalUrl' | 'gymName'
>;

export interface EmailSendResult {
  simulated: boolean;
}

const EMAIL_TIMEOUT_MS = 10_000;
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

export class EmailService {
  private transporter: Transporter | null = null;
  private transporterKey: string | null = null;

  constructor(
    private readonly configProvider: () => EmailConfig = getEmailConfig,
  ) {}

  isConfigured(): boolean {
    return this.configProvider().isConfigured;
  }

  private getTransporter(config: EmailConfig): Transporter {
    const key = `${config.host}:${config.port}:${config.secure}:${config.user}`;
    if (!this.transporter || this.transporterKey !== key) {
      this.transporter = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: {
          user: config.user,
          pass: config.pass,
        },
        connectionTimeout: EMAIL_TIMEOUT_MS,
        greetingTimeout: EMAIL_TIMEOUT_MS,
        socketTimeout: EMAIL_TIMEOUT_MS,
      });
      this.transporterKey = key;
    }
    return this.transporter;
  }

  private async sendWithBrevo(
    config: EmailConfig,
    params: {
      to: string;
      memberName: string;
      subject: string;
      html: string;
      text: string;
    },
  ): Promise<void> {
    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'api-key': config.brevoApiKey!,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          name: config.fromName,
          email: config.fromAddress,
        },
        to: [
          {
            email: params.to,
            name: params.memberName,
          },
        ],
        subject: params.subject,
        htmlContent: params.html,
        textContent: params.text,
      }),
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `Error al enviar correo vía Brevo (${response.status})${errorBody ? `: ${errorBody}` : ''}`,
      );
    }
  }

  async sendMembershipExpirationNotice(
    data: SendExpirationEmailPayload,
  ): Promise<EmailSendResult> {
    const config = this.configProvider();
    const { subject, html, text } = buildMembershipExpiringEmail({
      ...data,
      portalUrl: config.portalUrl,
      gymName: config.fromName,
    });

    if (!config.isConfigured) {
      console.log(
        [
          '==================== [EMAIL SIMULATION] ====================',
          `Para:        ${data.to}`,
          `Asunto:      ${subject}`,
          `Socio:       ${data.memberName}`,
          `Plan:        ${data.planName}`,
          `Vencimiento: ${data.expirationDate.toLocaleDateString('es-AR')}`,
          `Estado:      ${data.isExpired ? 'VENCIDA' : 'PRÓXIMA A VENCER'}`,
          '------------------------------------------------------------',
          text,
          '============================================================',
        ].join('\n'),
      );
      return { simulated: true };
    }

    if (config.brevoApiKey) {
      await this.sendWithBrevo(config, {
        to: data.to,
        memberName: data.memberName,
        subject,
        html,
        text,
      });
      return { simulated: false };
    }

    const transporter = this.getTransporter(config);
    await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromAddress}>`,
      to: data.to,
      subject,
      text,
      html,
    });

    return { simulated: false };
  }
}
