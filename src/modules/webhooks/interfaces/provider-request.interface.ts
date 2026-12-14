import type { Request } from 'express';

export interface ProviderRequest extends Request {
  providerAccess: {
    workspaceId: string;
    provider: string;
  };
}