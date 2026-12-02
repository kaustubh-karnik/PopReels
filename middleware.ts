import {withAuth} from "next-auth/middleware"
import { NextResponse } from "next/server";

export default withAuth(
    function middleware() {
        return NextResponse.next();
    },
    {
        pages: { signIn: "/login" },
        callbacks: {
            authorized({req, token}) {
                const { pathname } = req.nextUrl;
                // Allow access to public routes
                if (
                    pathname === "/" ||
                    pathname.startsWith("/login") ||
                    pathname.startsWith("/register") ||
                    pathname.startsWith("/api/auth") ||
                    // Webhooks come from other servers (no session); each verifies its own signature
                    pathname.startsWith("/api/webhooks/") ||
                    // Docker healthcheck and the deploy script (no session)
                    pathname === "/api/health" ||
                    (pathname === "/api/video" && req.method === "GET")
                ) {
                    return true;
                }

                return !!token; // only allow authenticated users
            },
        },
    }
)

// Skip Next.js internals and any static file with an extension (e.g. /logo-bg.png from public/)
export const config = {matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"]}    