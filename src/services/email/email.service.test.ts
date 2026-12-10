import { describe, it, expect, vi, beforeEach } from 'vitest';
import nodemailer from 'nodemailer';
import { EmailService } from './email.service.js';
import { buildMembershipExpiringEmail } from './templates/membershipExpiringTemplate.js';

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(),
  },
}));

describe('buildMembershipExpiringEmail', () => {
  it('generates expiring email copy and escapes HTML safely', () => {
    const built = buildMembershipExpiringEmail({
      to: 'juan@example.com',
      memberName: 'Juan <script>alert(1)</script>',
      planName: 'Plan Full & Pro',
      expirationDate: new Date(2026, 11, 20),
      price: 25000,
      isExpired: false,
      portalUrl: 'https://gym.example.com',
      gymName: 'MyGymManager',
    });

    expect(built.subject).toBe(
      'Tu membresía en MyGymManager está próxima a vencer',
    );
    expect(built.html).toContain('Juan &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(built.html).not.toContain('<script>');
    expect(built.html).toContain('Plan Full &amp; Pro');
    expect(built.html).toContain('20/12/2026');
    expect(built.html).toContain('Ingresar al portal');
    expect(built.html).toContain('https://gym.example.com');
    expect(built.text).toContain('vence el 20/12/2026');
    expect(built.text).toContain('Ingresar al portal: https://gym.example.com');
  });

  it('adapts copy for already expired memberships and omits portal CTA when portalUrl is absent', () => {
    const built = buildMembershipExpiringEmail({
      to: 'ana@example.com',
      memberName: 'Ana Gómez',
      planName: 'Plan Básico',
      expirationDate: new Date(2026, 10, 10),
      price: 15000,
      isExpired: true,
    });

    expect(built.subject).toBe('Tu membresía en MyGymManager ha vencido');
    expect(built.html).toContain('Tu membresía se encuentra vencida');
    expect(built.html).toContain('venció el <strong>10/11/2026</strong>');
    expect(built.html).not.toContain('Ingresar al portal');
    expect(built.text).toContain('venció el 10/11/2026');
    expect(built.text).not.toContain('Ingresar al portal');
  });
});

describe('EmailService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('simulates email in console when neither Brevo nor SMTP is configured', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const service = new EmailService(() => ({
      brevoApiKey: '',
      host: '',
      port: 587,
      secure: false,
      user: '',
      pass: '',
      fromName: 'MyGymManager',
      fromAddress: 'no-reply@mygymmanager.local',
      portalUrl: 'http://localhost:5173',
      isConfigured: false,
    }));

    const result = await service.sendMembershipExpirationNotice({
      to: 'socio@example.com',
      memberName: 'Carlos Pérez',
      planName: 'Mensual',
      expirationDate: new Date(2026, 11, 5),
      price: 20000,
      isExpired: false,
    });

    expect(result).toEqual({ simulated: true });
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalledTimes(1);
    expect(consoleSpy.mock.calls[0][0]).toContain('[EMAIL SIMULATION]');
    expect(consoleSpy.mock.calls[0][0]).toContain('socio@example.com');

    consoleSpy.mockRestore();
  });

  it('sends email via Brevo HTTP API when brevoApiKey is configured', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: vi.fn().mockResolvedValue('{"messageId":"brevo-1"}'),
    });
    vi.stubGlobal('fetch', fetchMock);

    const service = new EmailService(() => ({
      brevoApiKey: 'xkeysib-test-key',
      host: '',
      port: 587,
      secure: false,
      user: '',
      pass: '',
      fromName: 'MyGymManager',
      fromAddress: 'gym@example.com',
      portalUrl: 'https://app.mygymmanager.com',
      isConfigured: true,
    }));

    const result = await service.sendMembershipExpirationNotice({
      to: 'socio@example.com',
      memberName: 'Lucía Díaz',
      planName: 'Trimestral',
      expirationDate: new Date(2026, 11, 15),
      price: 50000,
      isExpired: false,
    });

    expect(result).toEqual({ simulated: false });
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.brevo.com/v3/smtp/email',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'api-key': 'xkeysib-test-key',
        }),
      }),
    );
  });

  it('sends email via nodemailer when SMTP is configured', async () => {
    const sendMailMock = vi.fn().mockResolvedValue({ messageId: 'msg-1' });
    vi.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail: sendMailMock,
    } as never);

    const service = new EmailService(() => ({
      brevoApiKey: '',
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      user: 'ethereal-user',
      pass: 'ethereal-pass',
      fromName: 'MyGymManager',
      fromAddress: 'noreply@mygymmanager.com',
      portalUrl: 'https://app.mygymmanager.com',
      isConfigured: true,
    }));

    const result = await service.sendMembershipExpirationNotice({
      to: 'socio@example.com',
      memberName: 'Lucía Díaz',
      planName: 'Trimestral',
      expirationDate: new Date(2026, 11, 15),
      price: 50000,
      isExpired: false,
    });

    expect(result).toEqual({ simulated: false });
    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: 'ethereal-user',
        pass: 'ethereal-pass',
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
    });
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"MyGymManager" <noreply@mygymmanager.com>',
        to: 'socio@example.com',
        subject: 'Tu membresía en MyGymManager está próxima a vencer',
      }),
    );
  });
});
