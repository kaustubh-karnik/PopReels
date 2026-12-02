import Navbar from "../components/Navbar";
import { ProfileSkeleton } from "../components/ProfileSkeleton";
import { TopLoadBar } from "@/components/ui/pop-loader";

export default function Loading() {
  return (
    <>
      <TopLoadBar />
      <Navbar />
      <ProfileSkeleton />
    </>
  );
}
