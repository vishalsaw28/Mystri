import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)) });
config();

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().default(4000),
    POSTGRES_URL: z.string().url().optional(),
    REDIS_URL: z.string().url().default("redis://localhost:6379"),
    WEB_BASE_URL: z.string().url().default("http://localhost:5173"),
    JWT_ACCESS_SECRET: z.string().default("local-development-access-secret-change-me"),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    OTP_DELIVERY_MODE: z.enum(["console", "msg91"]).default("console"),
    MSG91_AUTH_KEY: z.string().optional(),
    MSG91_SMS_TEMPLATE_ID: z.string().optional(),
    MSG91_CONTACT_TEMPLATE_ID: z.string().optional(),
    API_BASE_URL: z.string().url().default("http://localhost:4000"),
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional()
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === "production") {
      for (const key of [
        "POSTGRES_URL",
        "MSG91_CONTACT_TEMPLATE_ID",
        "CLOUDINARY_CLOUD_NAME",
        "CLOUDINARY_API_KEY",
        "CLOUDINARY_API_SECRET"
      ] as const) {
        if (!value[key])
          context.addIssue({ code: "custom", path: [key], message: "Required in production" });
      }
      if (!value.WEB_BASE_URL.startsWith("https://"))
        context.addIssue({
          code: "custom",
          path: ["WEB_BASE_URL"],
          message: "Use HTTPS in production"
        });
    }
    if (value.NODE_ENV === "production" && value.JWT_ACCESS_SECRET.length < 32) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "JWT_ACCESS_SECRET must be at least 32 characters in production",
        path: ["JWT_ACCESS_SECRET"]
      });
    }

    if (
      value.NODE_ENV === "production" &&
      value.JWT_ACCESS_SECRET === "local-development-access-secret-change-me"
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Set a private JWT_ACCESS_SECRET before running in production",
        path: ["JWT_ACCESS_SECRET"]
      });
    }

    if (value.NODE_ENV === "production" && value.OTP_DELIVERY_MODE !== "msg91") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "OTP_DELIVERY_MODE must be msg91 in production",
        path: ["OTP_DELIVERY_MODE"]
      });
    }

    if (
      value.OTP_DELIVERY_MODE === "msg91" &&
      (!value.MSG91_AUTH_KEY || !value.MSG91_SMS_TEMPLATE_ID)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "MSG91_AUTH_KEY and MSG91_SMS_TEMPLATE_ID are required when OTP_DELIVERY_MODE is msg91",
        path: ["MSG91_SMS_TEMPLATE_ID"]
      });
    }
  });

export const env = envSchema.parse(process.env);
