import { GamePage, metadataFor } from "../GamePage";
import { StarShapes } from "./Stars";

export const metadata = metadataFor("stars");

export default function Page() {
  return (
    <GamePage slug="stars">
      <StarShapes />
    </GamePage>
  );
}
