import { Layout } from "@/components/layout/layout";
import { BookOpen, LayoutDashboard, FileText, BarChart, Users, Shield } from "lucide-react";

interface PagePlaceholderProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  accent?: string;
}

export function PagePlaceholder({ title, description, icon, accent = "bg-emerald-50 text-emerald-600" }: PagePlaceholderProps) {
  return (
    <Layout>
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6">
        <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-6 ${accent}`}>
          {icon}
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">{title}</h2>
        <p className="text-slate-600 max-w-md">{description}</p>
      </div>
    </Layout>
  );
}

export default function PlaceholderIcon({ type }: { type: "users" | "teachers" | "students" | "settings" | "reports" | "classes" | "materials" | "assignments" | "grades" }) {
  const icons: Record<string, React.ReactNode> = {
    users: <Users className="w-10 h-10" />,
    teachers: <BookOpen className="w-10 h-10" />,
    students: <Users className="w-10 h-10" />,
    settings: <Shield className="w-10 h-10" />,
    reports: <BarChart className="w-10 h-10" />,
    classes: <LayoutDashboard className="w-10 h-10" />,
    materials: <BookOpen className="w-10 h-10" />,
    assignments: <FileText className="w-10 h-10" />,
    grades: <BarChart className="w-10 h-10" />,
  };
  return <>{icons[type] || icons.classes}</>;
}
