import { GamePage, metadataFor } from "../GamePage";
import { LongCat } from "./LongCat";

export const metadata = metadataFor("longcat");

export default function Page() {
  return (
    <GamePage slug="longcat">
      <LongCat />
    </GamePage>
  );
}
