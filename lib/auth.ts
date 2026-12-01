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
    async jwt({ user, token }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
      }
      // Sessions created before usernames existed: look it up once and keep it in the token
      if (!token.username && token.id) {
        await connectToDatabase();
        const dbUser = await User.findById(token.id, { username: 1 }).lean<{ username?: string }>();
        if (dbUser?.username) token.username = dbUser.username;
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.username = (token.username as string) ?? "";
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
