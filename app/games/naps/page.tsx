import { GamePage, metadataFor } from "../GamePage";
import { Naps } from "./Naps";

export const metadata = metadataFor("naps");

export default function Page() {
  return (
    <GamePage slug="naps">
      <Naps />
    </GamePage>
  );
}
