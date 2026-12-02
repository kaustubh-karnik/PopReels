import { NextResponse } from "next/server";
import { getUploadAuthParams } from "@imagekit/next/server";
import { currentUserId, route } from "@/lib/api";

/**
 * GET → short-lived ImageKit upload credentials. Logged-in users only: these tokens let the
 * browser upload straight into our ImageKit account. (The path sits under /api/auth, which the
 * middleware leaves public, so this check is the only thing guarding it.)
 */
export const GET = route(async () => {
    await currentUserId();

    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY?.trim();
    const publicKey = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY?.trim();
    const urlEndpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.trim();
    if (!privateKey || !publicKey || !urlEndpoint) {
        console.error("Missing ImageKit configuration:", { privateKey: !!privateKey, publicKey: !!publicKey, urlEndpoint: !!urlEndpoint });
        throw new Error("ImageKit keys are not configured");
    }

    const { token, expire, signature } = getUploadAuthParams({
        privateKey,
        publicKey,
        expire: Math.floor(Date.now() / 1000) + 30 * 60, // 30 minutes (ImageKit allows up to 1 hour)
    });
    return NextResponse.json({ token, expire, signature, publicKey, urlEndpoint });
});
