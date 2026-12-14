import type { Request } from 'express';

import type {
  AuthenticatedUser,
} from '../../auth/interfaces/authenticated-user.interface.js';

import type {
  WorkspaceRole,
} from '../../workspace-members/enums/workspace-role.enum.js';

export interface WorkspaceRequest extends Request {
  user: AuthenticatedUser;

  workspaceAccess?: {
    workspaceId: string;
    role: WorkspaceRole | 'platform_admin';
  };
}