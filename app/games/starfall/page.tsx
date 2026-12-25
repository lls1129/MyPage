import { GamePage, metadataFor } from "../GamePage";
import { Starfall } from "./Starfall";

export const metadata = metadataFor("starfall");

export default function Page() {
  return (
    <GamePage slug="starfall">
      <Starfall />
    </GamePage>
  );
}
