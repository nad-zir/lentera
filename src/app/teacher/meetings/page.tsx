import { MeetingsManager } from "@/components/meetings/meetings-manager";

export default function TeacherMeetingsPage() {
  return <MeetingsManager role="teacher" canCreate />;
}
