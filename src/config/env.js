import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const opcional = z.string().optional().transform((v) => v || undefined);

const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3333),
  HOST: opcional, // em produção, 127.0.0.1: só o Nginx alcança a API
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter ao menos 32 caracteres'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  SMTP_HOST: opcional,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: opcional,
  SMTP_PASS: opcional,
  EMAIL_REMETENTE: z.string().default('Sangue Bom <nao-responda@exemplo.com>'),
});

const resultado = esquema.safeParse(process.env);
if (!resultado.success) {
  console.error('Configuração inválida. Confira o arquivo .env:');
  for (const erro of resultado.error.issues) console.error(` - ${erro.path.join('.')}: ${erro.message}`);
  process.exit(1);
}

export const env = {
  ...resultado.data,
  origensPermitidas: resultado.data.FRONTEND_URL.split(',').map((url) => url.trim()),
};
