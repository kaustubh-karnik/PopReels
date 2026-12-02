import Navbar from "../../components/Navbar";
import { TopLoadBar } from "@/components/ui/pop-loader";
import { ProfileSkeleton } from "../../components/ProfileSkeleton";

export default function Loading() {
  return (
    <>
      <TopLoadBar />
      <Navbar />
      <ProfileSkeleton />
    </>
  );
}
