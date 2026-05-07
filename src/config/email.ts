import { Resend } from "resend";
import { env } from "./env";

interface EmailConfig {
  AppUrl:string;
  resend: string;
  EMAIL_FROM: string;
  ADMIN_EMAIL:string;
  FrontendUrl:string;
}

const emailConfig: EmailConfig = {
  AppUrl:env.appUrl,
  FrontendUrl:env.frontendUrl,
  resend: env.email.resend,
  EMAIL_FROM: env.email.from,
  ADMIN_EMAIL:env.email.admin_email,
};

const resend = new Resend(emailConfig.resend);

export { resend, emailConfig };