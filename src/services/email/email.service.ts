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

export class EmailService {
  private transporter: Transporter | null = null;
  private transporterKey: string | null = null;

  constructor(private readonly configProvider: () => EmailConfig = getEmailConfig) {}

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
      });
      this.transporterKey = key;
    }
    return this.transporter;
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

