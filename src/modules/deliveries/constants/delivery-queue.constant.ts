export const WEBHOOK_QUEUE = 'webhook-delivery';

export const WEBHOOK_JOB = 'deliver-webhook';

export interface WebhookJobData {
  deliveryId: string;
  generation: number;
  attempt: number;
}