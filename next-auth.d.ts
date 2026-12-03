import { DefaultSession } from "next-auth"

declare module "next-auth" {
  /**
   * Returned by `useSession`, `getSession` and received as a prop on the `SessionProvider` React Context
   */
  interface Session {
    user: {
      id: string
      username: string
      avatarUrl: string | null
    } & DefaultSession["user"]
  }

  interface User {
    username?: string
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string
    username?: string
    avatarUrl?: string // "" when the user has none
  }
}
