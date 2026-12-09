import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isAllowedEmail } from "@/lib/allowlist";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  pages: {
    signIn: "/acceso",
    error: "/acceso",
  },
  callbacks: {
    /**
     * The app's only front door. Without this, anyone with a Google account
     * would get in: the provider only proves WHO you are, not that you are
     * allowed. Google has already verified the address, but `email_verified` is
     * checked anyway so an unconfirmed profile is never trusted.
     */
    signIn({ profile }) {
      if (profile?.email_verified === false) return false;
      return isAllowedEmail(profile?.email, process.env.AUTH_ALLOWED_EMAIL);
    },
  },
});
