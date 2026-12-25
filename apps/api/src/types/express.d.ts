export interface AuthenticatedUser {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: 'admin' | 'member';
}

export type FamilyRole = 'responsible' | 'member';

export interface FamilyContext {
  familyId: string;
  familyName: string;
  role: FamilyRole;
  memberIds: string[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      familyContext?: FamilyContext;
    }
  }
}
