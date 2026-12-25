import { photosInDatabase } from "@/lib/storage";
import { QuoteWizard } from "./QuoteWizard";

export default function QuotePage() {
  return <QuoteWizard video={!photosInDatabase()} />;
}
