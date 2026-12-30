/* GG Trading — private plan link (/join/<plan id>), e.g. /join/custom-training for Custom Training with Brandon.
   The page itself is the portal kit's JoinPlanPage; this file adds the site header and footer. A plan id that
   isn't a paid plan in the catalog gets the normal Not Found page. */

import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import PricingCard from "@/components/PricingCard";
import { JoinPlanPage } from "@/portal";
import { findPlan } from "@shared/catalog";
import NotFound from "./NotFound";

export default function Join({ params }: { params: { plan: string } }) {
  const target = findPlan(params.plan);
  if (!target || target.amount <= 0) return <NotFound />;
  return (
    <>
      <Navbar />
      <main className="min-h-[60vh] bg-[oklch(0.09_0.03_265)] text-white">
        <JoinPlanPage planId={target.id} renderCard={(plan, footer) => <PricingCard plan={plan} footer={footer} />} />
      </main>
      <Footer />
    </>
  );
}
