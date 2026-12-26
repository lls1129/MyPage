import type { Metadata } from "next";
import { PageShell } from "../../components/PageShell";
import { Yours } from "./Yours";
import "./pet.css";

export const metadata: Metadata = {
  title: "your own pet · my world",
  description: "choose a little one, give it a name, and look after it a bit",
};

export default function Page() {
  return (
    <PageShell>
      <Yours />
    </PageShell>
  );
}
