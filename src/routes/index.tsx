import { createFileRoute } from "@tanstack/react-router";

import { Museum } from "@/components/museum/Museum";

const title = "Maren Holt, object designer";
const description = "Twelve objects in three sunlit halls. Walk through a 3D museum and open any of them.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <Museum />;
}
