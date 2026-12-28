import { permanentRedirect } from "next/navigation";

// Root redirects to the app home, permanently, so search engines index /home
export default function Root() {
  permanentRedirect("/home");
}
