export enum DeliveryStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  PROCESSING = 'processing',
  RETRYING = 'retrying',
  DELIVERED = 'delivered',
  DEAD_LETTER = 'dead_letter',
  SKIPPED = 'skipped',
}