import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENV, type Env } from '../../config/env';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Sends email over SMTP when SMTP_URL is set. Without it nothing leaves the server: in development the
 * message is printed to the API log so the flow can be tried locally; in production it is dropped with a
 * warning (the log never contains the message, because reset links are credentials).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.transport = env.SMTP_URL ? createTransport(env.SMTP_URL) : null;
  }

  get configured(): boolean {
    return this.transport !== null;
  }

  async send(message: MailMessage): Promise<void> {
    if (this.transport) {
      await this.transport.sendMail({ from: this.env.MAIL_FROM, ...message });
      return;
    }
    if (this.env.NODE_ENV === 'production') {
      this.logger.warn(`SMTP_URL is not set: the email "${message.subject}" was not sent.`);
      return;
    }
    this.logger.log(`[dev mail] To: ${message.to} · ${message.subject}\n${message.text}`);
  }
}
