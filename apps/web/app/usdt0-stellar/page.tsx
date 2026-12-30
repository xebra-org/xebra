import { DocPage, docMetadata } from "../../components/content/doc-page";

// Read again hourly: the chains and fees it states follow the contracts.
export const revalidate = 3600;

export function generateMetadata() {
  return docMetadata("/usdt0-stellar");
}

export default function Page() {
  return <DocPage path="/usdt0-stellar" />;
}
