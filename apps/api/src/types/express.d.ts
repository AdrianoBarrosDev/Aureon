export interface AuthenticatedUser {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: 'admin' | 'member';
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
