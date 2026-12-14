import {
  PlatformRole,
} from '../../users/enums/platform-role.enum.js';

export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName?: string;
  email: string;
  platformRole: PlatformRole;
}