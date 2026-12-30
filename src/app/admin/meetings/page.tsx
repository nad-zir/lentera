import { MeetingsManager } from "@/components/meetings/meetings-manager";

export default function AdminMeetingsPage() {
  return <MeetingsManager role="admin" canCreate />;
}
