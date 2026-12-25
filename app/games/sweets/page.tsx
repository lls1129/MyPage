import { GamePage, metadataFor } from "../GamePage";
import { Sweets } from "./Sweets";

export const metadata = metadataFor("sweets");

export default function Page() {
  return (
    <GamePage slug="sweets">
      <Sweets />
    </GamePage>
  );
}
