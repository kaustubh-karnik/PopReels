"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { upload, ImageKitAbortError } from "@imagekit/next";
import { toast } from "sonner";
import { CheckCircle2, FileVideo, Lightbulb, RotateCcw, Send, UploadCloud, X } from "lucide-react";
import Navbar from "../components/Navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { VIDEO_FOLDER, VIDEO_MAX_INPUT_BYTES, VIDEO_MAX_SECONDS, formatBytes, formatDuration } from "@/lib/media";
import { prepareVideo, VideoRejectedError } from "@/lib/compress-video";
import { startNavigationProgress } from "../components/NavigationProgress";

const TITLE_MAX = 100;
const DESCRIPTION_MAX = 500;

const TIPS = [
  "Shoot vertical (9:16) so it fills the screen.",
  "Hook viewers in the first 2 seconds.",
  "Keep it short: 15–60 seconds performs best.",
  "Write a title that tells people why to watch.",
];

type Stage = "optimizing" | "uploading";

export default function UploadPage() {
  const router = useRouter();
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [stage, setStage] = useState<Stage | null>(null); // null when idle
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState("");
  const [uploadedFileId, setUploadedFileId] = useState("");
  const [uploadedBytes, setUploadedBytes] = useState<number | null>(null); // size after optimizing
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Local preview of the chosen file; free the object URL when it changes
  useEffect(() => {
    if (!selectedFile) return setPreviewUrl("");
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const acceptFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      toast.error("Invalid file type", { description: "Please select a video file" });
      return;
    }
    if (file.size > VIDEO_MAX_INPUT_BYTES) {
      toast.error("File too large", { description: `Maximum file size is ${formatBytes(VIDEO_MAX_INPUT_BYTES)}` });
      return;
    }
    setSelectedFile(file);
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, TITLE_MAX));
    startUpload(file);
  };

  const startUpload = async (original: File) => {
    setStage("optimizing");
    setUploadProgress(0);
    setUploadedVideoUrl("");
    setUploadedFileId("");
    setUploadedBytes(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // 1. Shrink big files in the browser first (skipped when the file is already small)
      const prepared = await prepareVideo(original, {
        signal: controller.signal,
        onProgress: (f) => setUploadProgress(Math.round(f * 100)),
      });
      const file = prepared.file;
      if (prepared.compressed) setUploadedBytes(file.size);

      // 2. Upload straight to ImageKit
      setStage("uploading");
      setUploadProgress(0);
      const authRes = await fetch("/api/auth/imagekit-auth");
      if (!authRes.ok) throw new Error("Authentication failed");
      const { token, signature, expire, publicKey } = await authRes.json();

      const res = await upload({
        file,
        fileName: file.name,
        publicKey,
        signature,
        expire,
        token,
        useUniqueFileName: true,
        folder: VIDEO_FOLDER,
        onProgress: (event) => setUploadProgress(Math.round((event.loaded / event.total) * 100)),
        abortSignal: controller.signal,
      });

      setUploadedVideoUrl(res.url || "");
      setUploadedFileId(res.fileId || "");
      toast.success("Upload complete!", {
        description: prepared.compressed
          ? `Optimized ${formatBytes(original.size)} → ${formatBytes(file.size)}. Add the details and publish.`
          : "Add the details and publish.",
      });
    } catch (err) {
      const aborted = err instanceof ImageKitAbortError || (err instanceof DOMException && err.name === "AbortError");
      if (aborted) {
        toast.info("Upload cancelled");
        handleReset();
      } else if (err instanceof VideoRejectedError) {
        toast.error("Can't use this video", { description: err.message });
        handleReset();
      } else {
        toast.error("Upload failed", { description: err instanceof Error ? err.message : "Please try again" });
      }
    } finally {
      setStage(null);
      abortControllerRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    abortControllerRef.current?.abort();
  };

  const handleReset = () => {
    setSelectedFile(null);
    setTitle("");
    setDescription("");
    setUploadProgress(0);
    setUploadedVideoUrl("");
    setUploadedFileId("");
    setUploadedBytes(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      toast.error("Missing details", { description: "Please add a title and a description." });
      return;
    }
    if (!uploadedVideoUrl) {
      toast.error("Video not uploaded", { description: "Please wait for the upload to finish." });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          fileId: uploadedFileId,
          videoUrl: uploadedVideoUrl,
          thumbnailUrl: uploadedVideoUrl,
          controls: true,
          transformation: { height: 1920, width: 1080, quality: 80 },
        }),
      });
      if (!response.ok) {
        const error = await response.json();
        // The server rejected the file itself (and deleted it from ImageKit): start over
        if (error.details?.field === "video") {
          toast.error("Can't use this video", { description: error.error || "Please choose another video" });
          handleReset();
          setSaving(false);
          return;
        }
        throw new Error(error.error || "Failed to save video");
      }
      toast.success("Reel published!", { description: "Your PopReel is now live." });
      startNavigationProgress("/home");
      router.push("/home");
    } catch (error) {
      console.error("Error saving video:", error);
      toast.error("Failed to publish", { description: error instanceof Error ? error.message : "Please try again" });
      setSaving(false);
    }
  };

  const uploading = stage !== null;
  const uploadDone = !!uploadedVideoUrl;

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-10 border-b-2 pb-8">
          <h1 className="mb-3 text-4xl sm:text-5xl">Upload a reel</h1>
          <p className="text-lg text-muted-foreground">Pick a clip, add the details and share your vibe.</p>
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* Left: file */}
          <section className="lg:col-span-5">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => acceptFile(e.target.files?.[0])}
            />

            {!selectedFile ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  acceptFile(e.dataTransfer.files[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInputRef.current?.click()}
                className={cn(
                  "flex aspect-[9/12] cursor-pointer flex-col items-center justify-center gap-6 rounded border-2 border-dashed p-8 text-center transition-all",
                  isDragging ? "scale-[1.01] bg-primary shadow-xl" : "bg-dots bg-card shadow-md hover:shadow-lg"
                )}
              >
                <div className="rounded border-2 bg-primary p-5 shadow-md">
                  <UploadCloud className="size-12" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl">{isDragging ? "Drop it!" : "Drag & drop your video"}</h2>
                  <p className="text-muted-foreground">or click to browse your files</p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Badge variant="outline">MP4 · MOV · WEBM</Badge>
                  <Badge variant="outline">Up to {formatDuration(VIDEO_MAX_SECONDS)} min</Badge>
                  <Badge variant="outline">Big files are optimized</Badge>
                  <Badge variant="outline">9:16 recommended</Badge>
                </div>
              </div>
            ) : (
              <Card className="gap-0 py-0">
                <div className="relative border-b-2 bg-black">
                  {previewUrl && (
                    <video src={previewUrl} controls playsInline className="mx-auto aspect-[9/16] max-h-[520px] object-contain" />
                  )}
                </div>
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start gap-3">
                    <FileVideo className="mt-0.5 size-5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{selectedFile.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatBytes(selectedFile.size)}
                        {uploadedBytes !== null && <> → {formatBytes(uploadedBytes)} optimized</>}
                      </p>
                    </div>
                    {uploadDone && (
                      <Badge className="bg-pop-green">
                        <CheckCircle2 /> Uploaded
                      </Badge>
                    )}
                  </div>

                  {uploading && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm font-medium">
                        <span className="flex items-center gap-2">
                          <Spinner /> {stage === "optimizing" ? "Optimizing…" : "Uploading…"}
                        </span>
                        <span className="font-head">{uploadProgress}%</span>
                      </div>
                      <Progress value={uploadProgress} />
                    </div>
                  )}

                  <div className="flex gap-3">
                    {uploading ? (
                      <Button variant="destructive" className="w-full" onClick={handleCancelUpload}>
                        <X /> Cancel {stage === "optimizing" ? "optimizing" : "upload"}
                      </Button>
                    ) : (
                      <Button variant="outline" className="w-full" onClick={handleReset} disabled={saving}>
                        <RotateCcw /> Choose a different video
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </section>

          {/* Right: details */}
          <section className="space-y-8 lg:col-span-7">
            <Card className="gap-6 py-6 shadow-lg">
              <CardHeader className="px-6">
                <CardTitle className="font-head text-2xl">Reel details</CardTitle>
                <CardDescription className="text-base">
                  {selectedFile ? "Tell people what they're about to watch." : "Choose a video to get started."}
                </CardDescription>
              </CardHeader>
              <CardContent className="px-6">
                <form onSubmit={handleSaveVideo} className="space-y-5">
                  <fieldset disabled={!selectedFile || saving} className="space-y-5 disabled:opacity-60">
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <Label htmlFor="title" className="font-head text-sm">
                          Title
                        </Label>
                        <span className="text-xs text-muted-foreground">
                          {title.length}/{TITLE_MAX}
                        </span>
                      </div>
                      <Input
                        id="title"
                        value={title}
                        maxLength={TITLE_MAX}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Give your reel a catchy title"
                        className="h-11 text-base"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <Label htmlFor="description" className="font-head text-sm">
                          Description
                        </Label>
                        <span className="text-xs text-muted-foreground">
                          {description.length}/{DESCRIPTION_MAX}
                        </span>
                      </div>
                      <Textarea
                        id="description"
                        value={description}
                        maxLength={DESCRIPTION_MAX}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="What's happening in this clip?"
                        className="min-h-32 text-base"
                        required
                      />
                    </div>
                  </fieldset>

                  <Button type="submit" size="lg" className="w-full" disabled={!uploadDone || saving}>
                    {saving ? (
                      <>
                        <Spinner /> Publishing…
                      </>
                    ) : uploading ? (
                      <>
                        {stage === "optimizing" ? "Optimizing" : "Waiting for upload"} ({uploadProgress}%)
                      </>
                    ) : (
                      <>
                        <Send /> Publish reel
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="gap-4 bg-accent py-6">
              <CardHeader className="px-6">
                <CardTitle className="flex items-center gap-2 font-head text-xl">
                  <Lightbulb className="size-5" /> Tips for a great reel
                </CardTitle>
              </CardHeader>
              <CardContent className="px-6">
                <ul className="space-y-2 text-base">
                  {TIPS.map((tip) => (
                    <li key={tip} className="flex gap-2">
                      <span className="font-head">→</span>
                      {tip}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>
        </div>
      </main>
    </>
  );
}
