import { GamePage, metadataFor } from "../GamePage";
import { Quilt } from "./Quilt";

export const metadata = metadataFor("quilt");

export default function Page() {
  return (
    <GamePage slug="quilt">
      <Quilt />
    </GamePage>
  );
}
