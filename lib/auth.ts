import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import User from "@/models/User";
import { connectToDatabase } from "./db";
import bcrypt from "bcryptjs";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text", placeholder: "you@example.com" },
        password: { label: "Password", type: "password" },
      },

      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email and password are required");
        }
        
        try{
            await connectToDatabase();
            const user = await User.findOne({ email: credentials.email.trim().toLowerCase() })

            if (!user) {
                throw new Error("User not found");
            }

            const isValidPassword = await bcrypt.compare(
                credentials.password,
                user.password 
            )

            if (!isValidPassword) {
                throw new Error("Invalid password");
            }

            return {
                id: user._id.toString(),
                email: user.email,
                username: user.username,
            };
        } catch (error) {
            console.error("Auth error:", error);
            throw new Error("Internal Server Error");
        }
      },
    }),
  ],

  callbacks: {
    async jwt({ user, token, trigger }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
      }
      // Reload from the database (never from the client) after a profile edit, or once for
      // sessions created before usernames / profile photos existed
      if (token.id && (trigger === "update" || !token.username || token.avatarUrl === undefined)) {
        await connectToDatabase();
        const dbUser = await User.findById(token.id, { username: 1, avatarUrl: 1 }).lean<{ username?: string; avatarUrl?: string }>();
        if (dbUser?.username) token.username = dbUser.username;
        token.avatarUrl = dbUser?.avatarUrl ?? "";
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.username = (token.username as string) ?? "";
        session.user.avatarUrl = token.avatarUrl || null;
      }
      return session;
    },
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },  
  session: { 
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  secret: process.env.NEXTAUTH_SECRET,

};
