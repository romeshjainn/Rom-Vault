import "server-only";
import { z } from "zod";

const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(32),
  SHARE_IP_SALT: z.string().min(32),
});

export type ServerEnv = {
  serviceRoleKey: string;
  cronSecret: string;
  shareIpSalt: string;
};

export function getServerEnv(): ServerEnv {
  const result = serverEnvSchema.safeParse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    CRON_SECRET: process.env.CRON_SECRET,
    SHARE_IP_SALT: process.env.SHARE_IP_SALT,
  });
  if (!result.success) {
    const keys = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))].join(", ");
    throw new Error(`Invalid server environment configuration: ${keys}`);
  }
  return {
    serviceRoleKey: result.data.SUPABASE_SECRET_KEY,
    cronSecret: result.data.CRON_SECRET,
    shareIpSalt: result.data.SHARE_IP_SALT,
  };
}

const initialPasswordSchema = z
  .string()
  .min(8)
  .refine((value) => !value.startsWith("replace-with-"));

export function getInitialPassword(): string | null {
  const result = initialPasswordSchema.safeParse(process.env.INITIAL_PASSWORD);
  return result.success ? result.data : null;
}
