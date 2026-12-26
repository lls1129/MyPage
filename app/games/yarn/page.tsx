import { GamePage, metadataFor } from "../GamePage";
import { Yarn } from "./Yarn";

export const metadata = metadataFor("yarn");

export default function Page() {
  return (
    <GamePage slug="yarn">
      <Yarn />
    </GamePage>
  );
}
