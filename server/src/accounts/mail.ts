// Sends the server's own emails over SMTP: Mailpit in Docker Compose, a real relay in production.
import { createTransport } from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export type SendMail = (mail: Mail) => Promise<void>;

const FROM = 'Area-Flow <no-reply@area-flow.localhost>';

/** The URL carries host, port, credentials and TLS: smtp://mailpit:1025, smtps://user:pass@relay:465. */
export function smtpMailer(smtpUrl: string): SendMail {
  const transport = createTransport(smtpUrl);
  return async (mail) => {
    await transport.sendMail({ from: FROM, ...mail });
  };
}

/** For building the app with no SMTP server: the OpenAPI script. */
export const offlineMailer: SendMail = () =>
  Promise.reject(new Error('No mailer: the app was built without SMTP'));
