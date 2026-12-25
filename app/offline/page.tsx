import { OfflineView } from "@/components/offline/OfflineView";

export const metadata = {
  title: "אין חיבור · Fit OS",
  robots: { index: false },
};

/** Shown by the service worker in place of a page that isn't stored on the device. */
export default function OfflinePage() {
  return <OfflineView />;
}
