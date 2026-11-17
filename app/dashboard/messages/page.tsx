import { PageHeader } from "../_components/page-header";
import { QuestionsManager } from "@/features/dashboard/components/questions-manager";

export default function MessagesPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="إيميلات التواصل"
        desc="الرسائل المرسلة من صفحة «تواصل معنا»"
      />
      <QuestionsManager kind="contact" />
    </div>
  );
}
