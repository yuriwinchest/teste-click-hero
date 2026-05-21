import { z } from 'zod';

export const violationTypes = [
  'PROHIBITED_TERM',
  'BRAND_VIOLATION',
  'COMPLIANCE_FAIL',
] as const;

export const severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

export const violationPayloadSchema = z.object({
  adId: z.string().min(1, 'adId is required'),
  tenantId: z.string().min(1, 'tenantId is required'),
  violationType: z.enum(violationTypes),
  severity: z.enum(severities),
  detectedAt: z.string().datetime({
    message: 'detectedAt must be a valid ISO 8601 datetime',
  }),
});

export type ViolationPayload = z.infer<typeof violationPayloadSchema>;
