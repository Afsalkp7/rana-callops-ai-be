import { PartialType } from '@nestjs/swagger';

import {
  WebhookConfigDto,
} from './create-workspace.dto.js';

export class UpdateWebhookDto extends PartialType(
  WebhookConfigDto,
  { skipNullProperties: false },
) {}