import { GamePage, metadataFor } from "../GamePage";
import { Melody } from "./Melody";

export const metadata = metadataFor("melody");

export default function Page() {
  return (
    <GamePage slug="melody">
      <Melody />
    </GamePage>
  );
}
