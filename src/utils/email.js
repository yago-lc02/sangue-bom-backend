import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

// Mensagens "enviadas" durante os testes automatizados.
export const caixaDeTeste = [];

const transporte = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      connectionTimeout: 4000,
      greetingTimeout: 4000,
      socketTimeout: 4000,
    })
  : null;

export async function enviarEmail({ para, assunto, texto }) {
  if (env.NODE_ENV === 'test') {
    caixaDeTeste.push({ para, assunto, texto });
    return;
  }
  if (transporte) {
    await transporte.sendMail({ from: env.EMAIL_REMETENTE, to: para, subject: assunto, text: texto });
    return;
  }
  if (env.NODE_ENV === 'production') throw new Error('SMTP não configurado');
  console.log(`\n[E-MAIL SIMULADO] Para: ${para}\nAssunto: ${assunto}\n${texto}\n`);
}
