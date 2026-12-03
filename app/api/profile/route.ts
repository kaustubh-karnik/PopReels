import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { ApiError, currentUserId, parseBody, route } from "@/lib/api";
import { updateProfileSchema } from "@/lib/validation";
import { deleteImagekitFile, verifyUploadedImage } from "@/lib/services/media";
import User from "@/models/User";

interface ProfileDoc {
    _id: unknown;
    username: string;
    email: string;
    avatarUrl?: string;
    avatarFileId?: string;
    bannerUrl?: string;
    bannerFileId?: string;
}

const FIELDS = { username: 1, email: 1, avatarUrl: 1, avatarFileId: 1, bannerUrl: 1, bannerFileId: 1 };

const toClient = (u: ProfileDoc) => ({
    _id: String(u._id),
    username: u.username,
    email: u.email,
    avatarUrl: u.avatarUrl ?? null,
    bannerUrl: u.bannerUrl ?? null,
});

/** GET → the logged-in user's editable profile. */
export const GET = route(async () => {
    const userId = await currentUserId();
    await connectToDatabase();
    const user = await User.findById(userId, FIELDS).lean<ProfileDoc>();
    if (!user) throw new ApiError(404, "User not found");
    return NextResponse.json(toClient(user));
});

/**
 * PATCH { username?, avatar?: { fileId, url } | null, banner?: { fileId, url } | null }
 * Images are uploaded to ImageKit by the browser first (like videos); null removes one.
 * A replaced or removed image is deleted from ImageKit.
 */
export const PATCH = route(async (request) => {
    const userId = await currentUserId();
    const body = await parseBody(request, updateProfileSchema);

    await connectToDatabase();
    const current = await User.findById(userId, FIELDS).lean<ProfileDoc>();
    if (!current) throw new ApiError(404, "User not found");

    // Files uploaded for this request: deleted again if the update doesn't go through
    const uploaded = [body.avatar?.fileId, body.banner?.fileId].filter(
        (id): id is string => !!id && id !== current.avatarFileId && id !== current.bannerFileId
    );

    const $set: Record<string, string> = {};
    const $unset: Record<string, 1> = {};
    try {
        if (body.username && body.username !== current.username) {
            if (await User.exists({ username: body.username, _id: { $ne: userId } })) {
                throw new ApiError(409, "That username is taken", { field: "username" });
            }
            $set.username = body.username;
        }

        for (const field of ["avatar", "banner"] as const) {
            const image = body[field];
            if (image === undefined) continue;
            if (image === null) {
                $unset[`${field}Url`] = 1;
                $unset[`${field}FileId`] = 1;
            } else if (image.fileId !== current[`${field}FileId`]) {
                await verifyUploadedImage(image.fileId, image.url, field);
                $set[`${field}Url`] = image.url;
                $set[`${field}FileId`] = image.fileId;
            }
        }

        if (Object.keys($set).length === 0 && Object.keys($unset).length === 0) {
            return NextResponse.json(toClient(current));
        }

        const updated = await User.findByIdAndUpdate(
            userId,
            { ...(Object.keys($set).length && { $set }), ...(Object.keys($unset).length && { $unset }) },
            { new: true, runValidators: true, projection: FIELDS }
        ).lean<ProfileDoc>();
        if (!updated) throw new ApiError(404, "User not found");

        // The old images aren't used anywhere any more
        for (const field of ["avatar", "banner"] as const) {
            const old = current[`${field}FileId`];
            if (old && old !== updated[`${field}FileId`]) await deleteImagekitFile(old);
        }
        return NextResponse.json(toClient(updated));
    } catch (error) {
        await Promise.all(uploaded.map(deleteImagekitFile));
        if ((error as { code?: number }).code === 11000) {
            throw new ApiError(409, "That username is taken", { field: "username" });
        }
        throw error;
    }
});
