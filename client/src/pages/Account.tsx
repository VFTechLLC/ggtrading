/* GG Trading — My account. The page itself is the portal kit's generic AccountPage (client/src/portal/pages);
   this file only adds the site header and footer. */

import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import { AccountPage } from "@/portal";

export default function Account() {
  return (
    <>
      <Navbar />
      <main className="min-h-[60vh] bg-[oklch(0.09_0.03_265)] text-white">
        <AccountPage />
      </main>
      <Footer />
    </>
  );
}
