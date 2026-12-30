import { MeetingsManager } from "@/components/meetings/meetings-manager";

export default function StudentMeetingsPage() {
  return <MeetingsManager role="student" canCreate={false} />;
}
